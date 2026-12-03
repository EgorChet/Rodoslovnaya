import { childrenOf, parentsOf, siblingsOf, spousesOf } from "./graph.js";
import type { Person, Tree } from "./types.js";

/**
 * Questions that would fill gaps in the tree, closest relatives first. They are rebuilt from the live tree after every
 * answer, so a new answer (for example a newly added father) brings its own follow-up questions into the queue.
 */
export type QuestionType = "birth" | "alive" | "death" | "marriage" | "father" | "mother" | "place";

export interface Question {
  /** Stable key, so a skipped ("don't know") question is not asked again. */
  key: string;
  type: QuestionType;
  personId: string;
  /** Steps from the person the quiz is centred on: 0 = them, 1 = parents/children/spouse/siblings, 2 = grandparents, uncles ... */
  dist: number;
  /** For "marriage": the other partner. */
  partnerId?: string;
}

/** Weight inside one circle: basic facts first, places and missing parents later. */
const WEIGHT: Record<QuestionType, number> = { birth: 1, alive: 2, death: 2, marriage: 3, father: 3, mother: 3, place: 4 };

/** Closest-first distance over every kind of family link. */
export function distances(tree: Tree, rootId: string): Map<string, number> {
  const dist = new Map<string, number>([[rootId, 0]]);
  let layer = [rootId];
  while (layer.length) {
    const next: string[] = [];
    for (const id of layer) {
      for (const n of [...parentsOf(tree, id), ...childrenOf(tree, id), ...spousesOf(tree, id), ...siblingsOf(tree, id)]) {
        if (!dist.has(n) && tree.persons[n]) {
          dist.set(n, dist.get(id)! + 1);
          next.push(n);
        }
      }
    }
    layer = next;
  }
  return dist;
}

const isPlaceholder = (p: Person) => !p.given.trim() || /^неизвестно/i.test(p.given) || /^неизвестно/i.test(p.surname);

export function buildQuestions(tree: Tree, rootId: string, today = new Date()): Question[] {
  const dist = distances(tree, rootId);
  const out: Question[] = [];
  const year = today.getFullYear();
  const seenFamilies = new Set<string>();

  for (const [id, d] of dist) {
    const p = tree.persons[id];
    if (!p || isPlaceholder(p)) continue;
    const by = p.birth?.date?.year;
    if (!by) out.push({ key: `birth:${id}`, type: "birth", personId: id, dist: d });
    if (by && !p.death && by < year - 90) out.push({ key: `alive:${id}`, type: "alive", personId: id, dist: d });
    if (p.death && !p.hideDeath && !p.death.date?.year) out.push({ key: `death:${id}`, type: "death", personId: id, dist: d });
    if (by && !p.birth?.place && d <= 3) out.push({ key: `place:${id}`, type: "place", personId: id, dist: d });

    if (d <= 3) {
      const fams = p.parentFamilyIds.map((f) => tree.families[f]).filter(Boolean);
      if (!fams.some((f) => f.husbandId)) out.push({ key: `father:${id}`, type: "father", personId: id, dist: d });
      if (!fams.some((f) => f.wifeId)) out.push({ key: `mother:${id}`, type: "mother", personId: id, dist: d });
    }
    if (d <= 2) {
      for (const fid of p.spouseFamilyIds) {
        const f = tree.families[fid];
        if (!f || !f.husbandId || !f.wifeId || f.marriage?.date?.year || seenFamilies.has(fid)) continue;
        seenFamilies.add(fid);
        const partnerId = f.husbandId === id ? f.wifeId : f.husbandId;
        if (tree.persons[partnerId] && !isPlaceholder(tree.persons[partnerId])) out.push({ key: `marriage:${fid}`, type: "marriage", personId: id, partnerId, dist: d });
      }
    }
  }
  const name = (q: Question) => tree.persons[q.personId]?.given ?? "";
  return out.sort((a, b) => a.dist - b.dist || WEIGHT[a.type] - WEIGHT[b.type] || name(a).localeCompare(name(b), "ru"));
}

/**
 * Places worth suggesting for `personId`: where their relatives were born, lived or married, nearest relatives first
 * (a person is most likely from the same part of the world as their family). Falls back to the whole tree's places.
 */
export function suggestPlaces(tree: Tree, personId: string, limit = 6): string[] {
  const near = distances(tree, personId);
  const score = new Map<string, number>();
  const add = (place: string | undefined, d: number) => {
    const t = place?.trim();
    if (!t) return;
    score.set(t, (score.get(t) ?? 0) + 1 / (1 + d));
  };
  for (const [id, d] of near) {
    if (id === personId || d > 3) continue;
    const p = tree.persons[id];
    add(p.birth?.place, d);
    add(p.death?.place, d + 1); // where they ended up counts a little less
  }
  for (const f of Object.values(tree.families)) {
    const d = Math.min(near.get(f.husbandId ?? "") ?? 9, near.get(f.wifeId ?? "") ?? 9);
    if (d <= 3) add(f.marriage?.place, d + 1);
  }
  const ranked = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  if (ranked.length >= limit) return ranked.slice(0, limit);
  // not enough close places: add the most common ones in the whole tree
  const overall = new Map<string, number>();
  for (const p of Object.values(tree.persons)) {
    const t = p.birth?.place?.trim();
    if (t) overall.set(t, (overall.get(t) ?? 0) + 1);
  }
  for (const [p] of [...overall.entries()].sort((a, b) => b[1] - a[1])) if (!ranked.includes(p)) ranked.push(p);
  return ranked.slice(0, limit);
}
