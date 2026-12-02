import compression from "compression";
import cors from "cors";
import express from "express";
import { addRelative, patchPerson, type PersonPatch, type Relation } from "../../core/edit.js";
import { writeGedcom } from "../../core/gedcomWrite.js";
import type { Tree } from "../../core/types.js";
import { createToken, requireAdmin, requireUser, roleForPassword } from "./auth.js";
import { demoTree } from "./data/demoTree.js";
import { createStorage, type TreeStorage } from "./storage/index.js";

const RELATIONS: Relation[] = ["father", "mother", "child", "spouse"];

export function createApp(storage: TreeStorage = createStorage()) {
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);

  const app = express();
  app.use(
    cors({
      origin(origin, callback) {
        callback(null, !origin || !allowedOrigins.length || allowedOrigins.includes(origin.replace(/\/$/, "")));
      },
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: "5mb" }));

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  /** Public: a made-up family so the open site shows something without a password. */
  app.get("/api/demo/tree", (_req, res) => res.json(demoTree()));

  app.post("/api/auth/login", (req, res) => {
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const role = roleForPassword(password);
    if (!role) {
      res.status(401).json({ error: "wrong password" });
      return;
    }
    res.json({ token: createToken(role), role });
  });

  app.get("/api/auth/me", requireUser, (req, res) => res.json({ role: req.role }));

  /** Admin and viewers see the whole tree (the app is behind a password). */
  app.get("/api/tree", requireUser, async (_req, res) => {
    const tree = await storage.load();
    if (!tree) {
      res.status(404).json({ error: "tree not loaded yet" });
      return;
    }
    res.json(tree);
  });

  app.patch("/api/persons/:id", requireAdmin, async (req, res) => {
    const tree = await storage.load();
    if (!tree) return void res.status(404).json({ error: "tree not loaded yet" });
    try {
      const next = patchPerson(tree, req.params.id, (req.body ?? {}) as PersonPatch);
      await storage.save(next);
      res.json(next);
    } catch (e) {
      res.status(400).json({ error: e instanceof Error ? e.message : "bad request" });
    }
  });

  app.post("/api/persons", requireAdmin, async (req, res) => {
    const tree = await storage.load();
    if (!tree) return void res.status(404).json({ error: "tree not loaded yet" });
    const { anchorId, relation, ...data } = (req.body ?? {}) as { anchorId?: string; relation?: Relation } & PersonPatch;
    if (!anchorId || !relation || !RELATIONS.includes(relation)) {
      res.status(400).json({ error: "anchorId and relation (father|mother|child|spouse) are required" });
      return;
    }
    try {
      const next = addRelative(tree, anchorId, relation, data);
      await storage.save(next);
      res.json(next);
    } catch (e) {
      res.status(400).json({ error: e instanceof Error ? e.message : "bad request" });
    }
  });

  /** Replace the whole tree (used by the import script and the "load GEDCOM" screen). */
  app.put("/api/tree", requireAdmin, async (req, res) => {
    const tree = req.body as Tree;
    if (!tree?.persons || !tree?.families) return void res.status(400).json({ error: "not a tree" });
    await storage.save(tree);
    res.json({ ok: true, persons: Object.keys(tree.persons).length });
  });

  app.get("/api/export.ged", requireAdmin, async (_req, res) => {
    const tree = await storage.load();
    if (!tree) return void res.status(404).json({ error: "tree not loaded yet" });
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="rodoslovnaya.ged"');
    res.send(writeGedcom(tree));
  });

  return app;
}
