import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { parseGedcom } from "../../core/gedcom.js";
import type { Tree } from "../../core/types.js";
import { createApp } from "../src/app.js";
import { demoTree } from "../src/data/demoTree.js";
import type { TreeStorage } from "../src/storage/index.js";

process.env.ADMIN_PASSWORD = "admin-pass";
process.env.VIEWER_PASSWORD = "viewer-pass";
process.env.AUTH_SECRET = "test-secret";

function memoryStorage(initial?: Tree): TreeStorage & { current?: Tree } {
  const s: TreeStorage & { current?: Tree } = {
    current: initial,
    async load() {
      return s.current;
    },
    async save(t) {
      s.current = t;
    },
  };
  return s;
}

async function withServer(storage: TreeStorage, fn: (base: string) => Promise<void>) {
  const server = createApp(storage).listen(0);
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    await fn(base);
  } finally {
    server.close();
  }
}

async function login(base: string, password: string): Promise<{ status: number; token?: string; role?: string }> {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const body = (await res.json()) as { token?: string; role?: string };
  return { status: res.status, ...body };
}

test("two passwords give two roles, a wrong password gives nothing", async () => {
  await withServer(memoryStorage(demoTree()), async (base) => {
    assert.equal((await login(base, "nope")).status, 401);
    assert.equal((await login(base, "")).status, 401);
    assert.equal((await login(base, "admin-pass")).role, "admin");
    assert.equal((await login(base, "viewer-pass")).role, "viewer");
  });
});

test("the demo tree is public, the real tree needs a login", async () => {
  await withServer(memoryStorage(demoTree()), async (base) => {
    assert.equal((await fetch(`${base}/api/demo/tree`)).status, 200);
    assert.equal((await fetch(`${base}/api/tree`)).status, 401);
    const viewer = await login(base, "viewer-pass");
    const res = await fetch(`${base}/api/tree`, { headers: { Authorization: `Bearer ${viewer.token}` } });
    assert.equal(res.status, 200);
  });
});

test("viewers cannot edit or export, the admin can", async () => {
  await withServer(memoryStorage(demoTree()), async (base) => {
    const viewer = await login(base, "viewer-pass");
    const admin = await login(base, "admin-pass");
    const patch = (token: string) =>
      fetch(`${base}/api/persons/@I1@`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ birthPlace: "Тверь" }),
      });
    assert.equal((await patch(viewer.token!)).status, 403);
    assert.equal((await patch(admin.token!)).status, 200);
    assert.equal((await fetch(`${base}/api/export.ged`, { headers: { Authorization: `Bearer ${viewer.token}` } })).status, 403);
    const ged = await fetch(`${base}/api/export.ged`, { headers: { Authorization: `Bearer ${admin.token}` } });
    assert.equal(ged.status, 200);
    assert.match(await ged.text(), /PLAC Тверь/);
  });
});

test("adding a relative creates the family links and survives a GEDCOM round trip", async () => {
  const storage = memoryStorage(demoTree());
  await withServer(storage, async (base) => {
    const admin = await login(base, "admin-pass");
    const res = await fetch(`${base}/api/persons`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({ anchorId: "@I5@", relation: "child", given: "Артём", surname: "Иванов", sex: "M", birthDate: "1 JAN 2040" }),
    });
    assert.equal(res.status, 200);
    const tree = (await res.json()) as Tree;
    const added = Object.values(tree.persons).find((p) => p.given === "Артём")!;
    assert.ok(added);
    assert.equal(added.parentFamilyIds.length, 1);
    // Round trip through the exporter keeps people and families.
    const ged = await (await fetch(`${base}/api/export.ged`, { headers: { Authorization: `Bearer ${admin.token}` } })).text();
    const back = parseGedcom(ged);
    assert.equal(Object.keys(back.persons).length, Object.keys(tree.persons).length);
    assert.equal(Object.keys(back.families).length, Object.keys(tree.families).length);
    assert.equal(back.persons[added.id].given, "Артём");
  });
});

test("a missing tree is a clear 404, not a crash", async () => {
  await withServer(memoryStorage(undefined), async (base) => {
    const viewer = await login(base, "viewer-pass");
    assert.equal((await fetch(`${base}/api/tree`, { headers: { Authorization: `Bearer ${viewer.token}` } })).status, 404);
  });
});
