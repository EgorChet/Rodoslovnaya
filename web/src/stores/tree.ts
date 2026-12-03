import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type { PersonPatch, Relation } from "@core/edit";
import { childrenOf, displayName, lifeSpan, parentsOf, siblingsOf, spousesOf } from "@core/graph";
import { kinship } from "@core/kinship";
import type { Person, Tree } from "@core/types";
import { demoTree } from "@core/demoTree";
import { addRelative as addRelativeTo, deletePerson, mergePersons, patchPerson, setMarriage } from "@core/edit";
import { readTree, writeTree } from "@/shared/api";
import { useAuth } from "./auth";

/** Lowercase and fold ё to е so "Алёшин" is found by "алешин". */
function fold(s: string): string {
  return s.toLowerCase().replace(/ё/g, "е");
}

export const useTree = defineStore("tree", () => {
  const tree = ref<Tree | null>(null);
  const loading = ref(false);
  const error = ref("");

  // "Who am I": chosen once per device; kinship and the home screen are centred on this person.
  const ME_KEY = "rodoslovnaya.me";
  const meId = ref<string | null>(readMe());
  function readMe(): string | null {
    try {
      return localStorage.getItem(ME_KEY);
    } catch {
      return null;
    }
  }
  function setMe(id: string | null) {
    meId.value = id;
    try {
      if (id) localStorage.setItem(ME_KEY, id);
      else localStorage.removeItem(ME_KEY);
    } catch {
      /* private mode: keep in memory */
    }
  }
  const defaultRoot = computed(() => tree.value?.rootId ?? Object.keys(tree.value?.persons ?? {})[0]);
  const rootId = computed(() => (meId.value && tree.value?.persons[meId.value] ? meId.value : defaultRoot.value));
  const count = computed(() => Object.keys(tree.value?.persons ?? {}).length);

  async function load() {
    const auth = useAuth();
    loading.value = true;
    error.value = "";
    try {
      if (auth.demo) tree.value = demoTree();
      else {
        const t = await readTree<Tree>(await auth.accessToken());
        if (!t) throw new Error("Дерево ещё не загружено в базу.");
        tree.value = t;
      }
    } catch (e) {
      error.value = e instanceof Error ? e.message : "Не удалось загрузить дерево";
    } finally {
      loading.value = false;
    }
  }

  function person(id: string | undefined): Person | undefined {
    return id ? tree.value?.persons[id] : undefined;
  }
  function name(id: string): string {
    const p = person(id);
    return p ? displayName(p) : "";
  }
  function years(id: string): string {
    const p = person(id);
    return p ? lifeSpan(p) : "";
  }
  function relation(id: string): string {
    if (!tree.value || !rootId.value) return "";
    return kinship(tree.value, rootId.value, id).label;
  }
  function parents(id: string) {
    return tree.value ? parentsOf(tree.value, id) : [];
  }
  function children(id: string) {
    return tree.value ? childrenOf(tree.value, id) : [];
  }
  function spouses(id: string) {
    return tree.value ? spousesOf(tree.value, id) : [];
  }
  function siblings(id: string) {
    return tree.value ? siblingsOf(tree.value, id) : [];
  }
  /** Father and mother of a person, in that order (either may be missing). */
  function fatherMother(id: string): [string | undefined, string | undefined] {
    const p = person(id);
    if (!p || !tree.value) return [undefined, undefined];
    for (const fid of p.parentFamilyIds) {
      const f = tree.value.families[fid];
      if (f && (f.husbandId || f.wifeId)) return [f.husbandId, f.wifeId];
    }
    return [undefined, undefined];
  }

  function search(query: string, limit = 30): Person[] {
    const q = fold(query.trim());
    if (!q || !tree.value) return [];
    const words = q.split(/\s+/);
    const hits: { p: Person; score: number }[] = [];
    for (const p of Object.values(tree.value.persons)) {
      const hay = fold(`${p.given} ${p.surname} ${p.marriedName ?? ""}`);
      if (words.every((w) => hay.includes(w))) {
        hits.push({ p, score: hay.startsWith(words[0]) || hay.includes(` ${words[0]}`) ? 0 : 1 });
      }
    }
    hits.sort((a, b) => a.score - b.score || (a.p.birth?.date?.year ?? 9999) - (b.p.birth?.date?.year ?? 9999));
    return hits.slice(0, limit).map((h) => h.p);
  }

  // --- admin edits: change a copy, save it, and only then show it (RLS in Supabase enforces "admin only") ---
  async function commit(next: Tree) {
    const auth = useAuth();
    if (auth.demo) throw new Error("В демо правки не сохраняются.");
    await writeTree(await auth.accessToken(), next);
    tree.value = next;
  }
  async function patch(id: string, data: PersonPatch) {
    if (!tree.value) throw new Error("Дерево не загружено");
    await commit(patchPerson(tree.value, id, data));
  }
  async function addRelative(anchorId: string, rel: Relation, data: PersonPatch) {
    if (!tree.value) throw new Error("Дерево не загружено");
    const before = new Set(Object.keys(tree.value.persons));
    const next = addRelativeTo(tree.value, anchorId, rel, data);
    await commit(next);
    return Object.keys(next.persons).find((id) => !before.has(id));
  }

  async function commitTree(next: Tree) {
    await commit(next);
  }
  async function marriage(aId: string, bId: string, data: { date?: string; place?: string }) {
    if (!tree.value) throw new Error("Дерево не загружено");
    await commit(setMarriage(tree.value, aId, bId, data));
  }
  /** The marriage event between two people, if one is recorded. */
  function marriageOf(aId: string, bId: string) {
    if (!tree.value) return undefined;
    const f = Object.values(tree.value.families).find((x) => (x.husbandId === aId && x.wifeId === bId) || (x.husbandId === bId && x.wifeId === aId));
    return f?.marriage;
  }

  async function remove(id: string) {
    if (!tree.value) throw new Error("Дерево не загружено");
    await commit(deletePerson(tree.value, id));
  }
  async function merge(keepId: string, dropId: string) {
    if (!tree.value) throw new Error("Дерево не загружено");
    await commit(mergePersons(tree.value, keepId, dropId));
  }

  /** Replace the whole tree (admin: loading a fresh GEDCOM export). */
  async function replaceAll(next: Tree) {
    await commit(next);
  }

  return { commitTree, marriage, marriageOf, remove, merge, replaceAll, tree, loading, error, meId, setMe, rootId, count, load, person, name, years, relation, parents, children, spouses, siblings, fatherMother, search, patch, addRelative };
});
