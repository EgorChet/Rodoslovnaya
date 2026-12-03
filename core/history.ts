import type { Tree } from "./types.js";

/** What a change touched: the records before and after, keyed "p:<personId>" / "f:<familyId>" (null = did not exist). */
export interface Change {
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Compare two trees and return only the persons and families that differ (null if nothing changed). */
export function diffTrees(a: Tree, b: Tree): Change | null {
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  const scan = (prefix: "p" | "f", x: Record<string, unknown>, y: Record<string, unknown>) => {
    for (const id of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (!same(x[id], y[id])) {
        before[`${prefix}:${id}`] = x[id] ?? null;
        after[`${prefix}:${id}`] = y[id] ?? null;
      }
    }
  };
  scan("p", a.persons, b.persons);
  scan("f", a.families, b.families);
  return Object.keys(before).length ? { before, after } : null;
}

/** Put the "before" records back (used to undo a change). Records that did not exist before are removed. */
export function applyBefore(tree: Tree, change: Change): Tree {
  const t = JSON.parse(JSON.stringify(tree)) as Tree;
  for (const [key, val] of Object.entries(change.before)) {
    const [kind, ...rest] = key.split(":");
    const id = rest.join(":");
    const bag = (kind === "p" ? t.persons : t.families) as Record<string, unknown>;
    if (val === null) delete bag[id];
    else bag[id] = val;
  }
  t.updatedAt = new Date().toISOString();
  return t;
}
