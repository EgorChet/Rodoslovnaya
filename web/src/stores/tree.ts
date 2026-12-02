import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type { PersonPatch, Relation } from "@core/edit";
import { childrenOf, displayName, lifeSpan, parentsOf, siblingsOf, spousesOf } from "@core/graph";
import { kinship } from "@core/kinship";
import type { Person, Tree } from "@core/types";
import { api } from "@/shared/api";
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
      tree.value = auth.demo ? await api<Tree>("/api/demo/tree") : await api<Tree>("/api/tree", { token: auth.token });
    } catch (e) {
      error.value = e instanceof Error ? e.message : "Не удалось загрузить дерево";
      if ((e as { status?: number }).status === 401) auth.logout();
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

  // --- admin edits (the server enforces the role again) ---
  async function patch(id: string, data: PersonPatch) {
    const auth = useAuth();
    tree.value = await api<Tree>(`/api/persons/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(data), token: auth.token });
  }
  async function addRelative(anchorId: string, rel: Relation, data: PersonPatch) {
    const auth = useAuth();
    const before = new Set(Object.keys(tree.value?.persons ?? {}));
    tree.value = await api<Tree>("/api/persons", { method: "POST", body: JSON.stringify({ anchorId, relation: rel, ...data }), token: auth.token });
    return Object.keys(tree.value.persons).find((id) => !before.has(id));
  }

  return { tree, loading, error, meId, setMe, rootId, count, load, person, name, years, relation, parents, children, spouses, siblings, fatherMother, search, patch, addRelative };
});
