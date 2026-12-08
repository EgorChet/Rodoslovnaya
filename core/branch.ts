import type { Tree } from "./types.js";

/** Whose records a branch editor may touch: the root person, all their descendants, and the spouses in those marriages. */
export function branchScope(tree: Tree, rootId: string): { persons: Set<string>; families: Set<string> } {
  const down = new Set<string>();
  if (tree.persons[rootId]) down.add(rootId);
  const queue = [...down];
  const fams = Object.values(tree.families);
  while (queue.length) {
    const id = queue.pop()!;
    for (const f of fams) {
      if (f.husbandId !== id && f.wifeId !== id) continue;
      for (const c of f.childIds ?? []) if (!down.has(c)) (down.add(c), queue.push(c));
    }
  }
  const persons = new Set(down);
  const families = new Set<string>();
  for (const f of fams) {
    if ((f.husbandId && down.has(f.husbandId)) || (f.wifeId && down.has(f.wifeId))) {
      families.add(f.id);
      if (f.husbandId) persons.add(f.husbandId);
      if (f.wifeId) persons.add(f.wifeId);
    }
  }
  return { persons, families };
}

/**
 * Why a change by a branch editor is not allowed (null = fine). Existing people and marriages outside the branch
 * must stay as they were; new people may be added only inside it. The same rule is enforced in the database.
 */
export function branchViolation(before: Tree, after: Tree, rootId: string): string | null {
  const scope = branchScope(before, rootId);
  const fresh = new Set(Object.keys(after.persons).filter((id) => !before.persons[id]));
  const ok = (id?: string) => !id || scope.persons.has(id) || fresh.has(id);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  for (const id of new Set([...Object.keys(before.persons), ...Object.keys(after.persons)])) {
    if (before.persons[id] && !same(before.persons[id], after.persons[id]) && !scope.persons.has(id)) return "person";
  }
  for (const id of new Set([...Object.keys(before.families), ...Object.keys(after.families)])) {
    const was = before.families[id];
    const now = after.families[id];
    if (same(was, now)) continue;
    if (was && !scope.families.has(id)) return "family";
    if (now && ![now.husbandId, now.wifeId, ...(now.childIds ?? [])].every(ok)) return "family";
  }
  return null;
}
