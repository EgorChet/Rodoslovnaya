import type { Person, Tree } from "./types.js";

export function parentsOf(tree: Tree, id: string): string[] {
  const p = tree.persons[id];
  if (!p) return [];
  const out: string[] = [];
  for (const fid of p.parentFamilyIds) {
    const f = tree.families[fid];
    if (!f) continue;
    if (f.husbandId) out.push(f.husbandId);
    if (f.wifeId) out.push(f.wifeId);
  }
  return [...new Set(out)];
}

export function childrenOf(tree: Tree, id: string): string[] {
  const p = tree.persons[id];
  if (!p) return [];
  const out: string[] = [];
  for (const fid of p.spouseFamilyIds) {
    const f = tree.families[fid];
    if (f) out.push(...f.childIds);
  }
  return [...new Set(out)];
}

export function spousesOf(tree: Tree, id: string): string[] {
  const p = tree.persons[id];
  if (!p) return [];
  const out: string[] = [];
  for (const fid of p.spouseFamilyIds) {
    const f = tree.families[fid];
    if (!f) continue;
    const other = f.husbandId === id ? f.wifeId : f.husbandId;
    if (other && other !== id) out.push(other);
  }
  return [...new Set(out)];
}

export function siblingsOf(tree: Tree, id: string): string[] {
  const p = tree.persons[id];
  if (!p) return [];
  const out: string[] = [];
  for (const fid of p.parentFamilyIds) {
    const f = tree.families[fid];
    if (f) out.push(...f.childIds.filter((c) => c !== id));
  }
  return [...new Set(out)];
}

/** Map of ancestor id to the minimum number of generations up from `id` (0 = the person). */
export function ancestorDistances(tree: Tree, id: string): Map<string, number> {
  const dist = new Map<string, number>([[id, 0]]);
  let frontier = [id];
  let depth = 0;
  while (frontier.length) {
    depth += 1;
    const next: string[] = [];
    for (const cur of frontier) {
      for (const par of parentsOf(tree, cur)) {
        if (!dist.has(par)) {
          dist.set(par, depth);
          next.push(par);
        }
      }
    }
    frontier = next;
  }
  return dist;
}

export function displayName(p: Person): string {
  const sur = p.marriedName && p.sex === "F" && p.marriedName !== p.surname ? `${p.surname} (${p.marriedName})` : p.surname;
  return [p.given, sur].filter(Boolean).join(" ").trim() || "Без имени";
}

export function yearOf(e: Person["birth"]): number | undefined {
  return e?.date?.year;
}

/** "1906 – 1990", "1944", "1869 – ?" */
export function lifeSpan(p: Person): string {
  const b = yearOf(p.birth);
  if (p.hideDeath) return b !== undefined ? String(b) : "";
  const d = yearOf(p.death);
  if (b === undefined && d === undefined) return "";
  if (p.death && d === undefined) return `${b ?? "?"} – ?`;
  if (!p.death) return b !== undefined ? String(b) : "";
  return `${b ?? "?"} – ${d}`;
}

/** True when the two people were a couple that is marked as divorced. */
export function isDivorced(tree: Tree, a: string, b: string): boolean {
  return Object.values(tree.families).some((f) => f.divorced && ((f.husbandId === a && f.wifeId === b) || (f.husbandId === b && f.wifeId === a)));
}
