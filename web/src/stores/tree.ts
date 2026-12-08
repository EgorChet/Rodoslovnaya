import { defineStore } from "pinia";
import { computed, ref } from "vue";
import type { PersonPatch, Relation } from "@core/edit";
import { childrenOf, displayName, lifeSpan, parentsOf, siblingsOf, spousesOf } from "@core/graph";
import { kinship } from "@core/kinship";
import { branchScope, branchViolation } from "@core/branch";
import { BRANCH_ME, BRANCH_ROOT } from "@/shared/api";
import type { Person, Tree } from "@core/types";
import { demoTree } from "@core/demoTree";
import { addRelative as addRelativeTo, deletePerson, mergePersons, patchPerson, setMarriage } from "@core/edit";
import { isDivorced } from "@core/graph";
import { diffTrees, applyBefore } from "@core/history";
import { addHistory, ApiError, markReverted, readTree, writeTreeIf, type HistoryRow } from "@/shared/api";
import { useAuth } from "./auth";

/** Lowercase and fold ё to е so "Алёшин" is found by "алешин". */
function fold(s: string): string {
  return s.toLowerCase().replace(/ё/g, "е");
}

export const useTree = defineStore("tree", () => {
  const tree = ref<Tree | null>(null);
  const stamp = ref<string | null>(null);
  const loading = ref(false);
  const error = ref("");

  // "Who am I": chosen once per device; kinship and the home screen are centred on this person.
  const ME_KEY = "rodoslovnaya.me";
  const meRaw = ref<string | null>(readMe());
  /** Сергей (the branch account) is always himself; everyone else chooses once per device. */
  const meId = computed<string | null>({ get: () => (useAuth().isBranch ? BRANCH_ME : meRaw.value), set: (v) => setMe(v) });
  function readMe(): string | null {
    try {
      return localStorage.getItem(ME_KEY);
    } catch {
      return null;
    }
  }
  /** Family members who chose themselves in the tree do not need to type their name again: it is their own. */
  function syncActor() {
    const auth = useAuth();
    const me = meId.value ? tree.value?.persons[meId.value] : undefined;
    if (!auth.isAdmin && !auth.actor && me) auth.setActor(displayName(me));
  }
  function setMe(id: string | null) {
    if (useAuth().isBranch) return;
    meRaw.value = id;
    queueMicrotask(syncActor);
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
        const row = await readTree<Tree>(await auth.accessToken());
        if (!row) throw new Error("Дерево ещё не загружено в базу.");
        tree.value = row.value;
        stamp.value = row.updatedAt;
        syncActor();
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

  /** Whether the signed-in person may edit this record (a branch editor: only Анна Митрофановна's line). */
  function canEdit(id: string): boolean {
    const auth = useAuth();
    if (!auth.isBranch) return true;
    return tree.value ? branchScope(tree.value, BRANCH_ROOT).persons.has(id) : false;
  }

  function search(query: string, limit = 30): Person[] {
    const q = fold(query.trim());
    if (!q || !tree.value) return [];
    const words = q.split(/\s+/);
    const hits: { p: Person; score: number }[] = [];
    for (const p of Object.values(tree.value.persons)) {
      const hay = fold(`${p.given} ${p.surname} ${p.marriedName ?? ""} ${p.birth?.place ?? ""} ${p.birth?.date?.year ?? ""} ${p.death?.date?.year ?? ""}`);
      if (words.every((w) => hay.includes(w))) {
        hits.push({ p, score: hay.startsWith(words[0]) || hay.includes(` ${words[0]}`) ? 0 : 1 });
      }
    }
    hits.sort((a, b) => a.score - b.score || (a.p.birth?.date?.year ?? 9999) - (b.p.birth?.date?.year ?? 9999));
    return hits.slice(0, limit).map((h) => h.p);
  }

  // --- edits: every change is saved only if nobody saved in between, then logged in the history ---
  const REL_RU: Record<string, string> = { father: "отец", mother: "мать", child: "ребёнок", spouse: "супруг(а)" };

  async function mutate(summary: string, personId: string | null, op: (t: Tree) => Tree, opts: { logSnapshots?: boolean } = {}): Promise<Tree> {
    const auth = useAuth();
    if (auth.demo) throw new Error("В демо правки не сохраняются.");
    for (let attempt = 0; attempt < 3; attempt++) {
      if (!tree.value || !stamp.value) throw new Error("Дерево не загружено");
      const base = tree.value;
      const next = op(base);
      if (auth.isBranch && branchViolation(base, next, BRANCH_ROOT)) throw new Error("Вам можно править только ветку Анны Митрофановны и её потомков.");
      try {
        const token = await auth.accessToken();
        stamp.value = await writeTreeIf(token, next, stamp.value);
        tree.value = next;
        const change = opts.logSnapshots === false ? null : diffTrees(base, next);
        void addHistory(token, { actor: auth.actorName, summary, person_id: personId, before: change?.before ?? null, after: change?.after ?? null }).catch(() => undefined);
        return next;
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          await load(); // someone else saved first: take their version and apply this change again
          continue;
        }
        throw e;
      }
    }
    throw new Error("Кто-то правит одновременно. Попробуйте ещё раз.");
  }

  async function patch(id: string, data: PersonPatch) {
    await mutate(`Правка: ${name(id)}`, id, (t) => patchPerson(t, id, data));
  }
  async function addRelative(anchorId: string, rel: Relation, data: PersonPatch) {
    const before = new Set(Object.keys(tree.value?.persons ?? {}));
    const who = `${data.given ?? ""} ${data.surname ?? ""}`.trim() || "без имени";
    const next = await mutate(`Добавлен(а) ${who} (${REL_RU[rel]} для ${name(anchorId)})`, anchorId, (t) => addRelativeTo(t, anchorId, rel, data));
    return Object.keys(next.persons).find((pid) => !before.has(pid));
  }
  async function marriage(aId: string, bId: string, data: { date?: string; place?: string; divorced?: boolean }) {
    const was = tree.value ? isDivorced(tree.value, aId, bId) : false;
    const lead = data.divorced && !was ? "Развод" : !data.divorced && was ? "Брак" : "Свадьба";
    await mutate(`${lead}: ${name(aId)} и ${name(bId)}`, aId, (t) => setMarriage(t, aId, bId, data));
  }
  const divorced = (aId: string, bId: string) => (tree.value ? isDivorced(tree.value, aId, bId) : false);
  /** The marriage event between two people, if one is recorded. */
  function marriageOf(aId: string, bId: string) {
    if (!tree.value) return undefined;
    const f = Object.values(tree.value.families).find((x) => (x.husbandId === aId && x.wifeId === bId) || (x.husbandId === bId && x.wifeId === aId));
    return f?.marriage;
  }
  async function remove(id: string) {
    await mutate(`Удалён(а): ${name(id)}`, null, (t) => deletePerson(t, id));
  }
  async function merge(keepId: string, dropId: string) {
    await mutate(`Объединение: ${name(dropId)} вошёл(ла) в ${name(keepId)}`, keepId, (t) => mergePersons(t, keepId, dropId));
  }
  /** Replace the whole tree (admin: a fresh GEDCOM). The history keeps only the note, not a snapshot. */
  async function replaceAll(next: Tree) {
    await mutate("Загружен новый файл GEDCOM", null, () => next, { logSnapshots: false });
  }
  /** Admin: undo one history entry by putting the old records back. */
  async function revert(row: HistoryRow) {
    if (!row.before) throw new Error("У этой записи нет данных для отката");
    await mutate(`Откат: ${row.summary}`, row.person_id, (t) => applyBefore(t, { before: row.before!, after: row.after ?? {} }));
    await markReverted(await useAuth().accessToken(), row.id);
  }

  /** Take back one change made a moment ago (used by the quiz "Undo"): only the records it touched are put back. */
  async function undoChange(summary: string, personId: string | null, change: { before: Record<string, unknown>; after: Record<string, unknown> }) {
    await mutate(summary, personId, (t) => applyBefore(t, change));
  }
  /** What a call to `patch`/`addRelative`/`marriage` changed, for undo. */
  function snapshot(): Tree | null {
    return tree.value;
  }

  return { undoChange, snapshot, revert, marriage, marriageOf, divorced, remove, merge, replaceAll, tree, loading, error, meId, setMe, rootId, count, load, person, name, years, relation, parents, children, spouses, siblings, fatherMother, search, patch, addRelative, canEdit };
});
