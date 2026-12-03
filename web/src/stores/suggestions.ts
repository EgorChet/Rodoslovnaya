import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { addRelative, patchPerson, setMarriage, type PersonPatch, type Relation } from "@core/edit";
import { addSuggestion, decideSuggestion, listSuggestions, type SuggestionRow } from "@/shared/api";
import { useAuth } from "./auth";
import { useTree } from "./tree";

const AUTHOR_KEY = "rodoslovnaya.author";

export const useSuggestions = defineStore("suggestions", () => {
  const list = ref<SuggestionRow[]>([]);
  const loading = ref(false);
  const count = computed(() => list.value.length);

  function savedAuthor(): string {
    try {
      return localStorage.getItem(AUTHOR_KEY) ?? "";
    } catch {
      return "";
    }
  }
  function rememberAuthor(name: string) {
    try {
      localStorage.setItem(AUTHOR_KEY, name);
    } catch {
      /* ignore */
    }
  }

  /** Family member: send a proposal. Admin: not used (admin edits directly). */
  async function submit(row: { person_id: string; kind: "edit" | "add" | "marriage"; relation?: Relation; payload: Record<string, unknown>; author: string }) {
    const auth = useAuth();
    if (auth.demo) throw new Error("В демо предложения не отправляются.");
    rememberAuthor(row.author);
    await addSuggestion(await auth.accessToken(), { ...row, relation: row.relation ?? null });
  }

  async function load() {
    const auth = useAuth();
    if (!auth.isAdmin) return;
    loading.value = true;
    try {
      list.value = await listSuggestions(await auth.accessToken());
    } catch {
      /* the count is a convenience; ignore errors */
    } finally {
      loading.value = false;
    }
  }

  /** Admin: apply a proposal to the tree, then mark it accepted. */
  async function accept(s: SuggestionRow) {
    const auth = useAuth();
    const tree = useTree();
    if (!tree.tree) throw new Error("Дерево не загружено");
    const data = s.payload as unknown as PersonPatch & { spouseId?: string };
    if (s.kind === "edit") await tree.commitTree(patchPerson(tree.tree, s.person_id, data));
    else if (s.kind === "add") await tree.commitTree(addRelative(tree.tree, s.person_id, s.relation as Relation, data));
    else await tree.commitTree(setMarriage(tree.tree, s.person_id, String(data.spouseId), { date: data.marriageDate, place: data.marriagePlace }));
    await decideSuggestion(await auth.accessToken(), s.id, "accepted");
    list.value = list.value.filter((x) => x.id !== s.id);
  }

  async function reject(s: SuggestionRow) {
    const auth = useAuth();
    await decideSuggestion(await auth.accessToken(), s.id, "rejected");
    list.value = list.value.filter((x) => x.id !== s.id);
  }

  return { list, loading, count, savedAuthor, submit, load, accept, reject };
});
