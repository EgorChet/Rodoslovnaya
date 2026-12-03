<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import type { SuggestionRow } from "@/shared/api";
import { dateRu } from "@/shared/format";
import { parseDate } from "@core/gedcom";
import { useSuggestions } from "@/stores/suggestions";
import { useTree } from "@/stores/tree";

const router = useRouter();
const store = useSuggestions();
const tree = useTree();
const busy = ref("");
const error = ref("");

onMounted(() => void store.load());

const LABELS: Record<string, string> = {
  given: "Имя", surname: "Фамилия", marriedName: "Фамилия в браке", sex: "Пол", birthDate: "Дата рождения", birthPlace: "Место рождения",
  deceased: "Умер(ла)", deathDate: "Дата смерти", deathPlace: "Место смерти", notes: "Заметки", marriageDate: "Дата свадьбы", marriagePlace: "Место свадьбы",
};
const REL: Record<string, string> = { father: "Добавить отца", mother: "Добавить мать", child: "Добавить ребёнка", spouse: "Добавить супруга(у)" };

function lines(s: SuggestionRow): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(s.payload)) {
    if (k === "spouseId" || v === "" || v === undefined || (Array.isArray(v) && !v.length) || (k === "sex" && v === "U")) continue;
    let val = Array.isArray(v) ? v.join(" / ") : v === true ? "да" : v === false ? "нет" : v === "M" ? "мужской" : v === "F" ? "женский" : String(v);
    if (k === "birthDate" || k === "deathDate" || k === "marriageDate") val = `${val} (${dateRu(parseDate(String(v)))})`;
    out.push(`${LABELS[k] ?? k}: ${val}`);
  }
  return out;
}
function title(s: SuggestionRow): string {
  const who = tree.name(s.person_id) || "(человек удалён)";
  if (s.kind === "edit") return `Правка: ${who}`;
  if (s.kind === "marriage") return `Свадьба: ${who} и ${tree.name(String(s.payload.spouseId))}`;
  return `${REL[s.relation ?? ""] ?? "Добавить"}: ${who}`;
}
async function run(s: SuggestionRow, ok: boolean) {
  busy.value = s.id;
  error.value = "";
  try {
    if (ok) await store.accept(s);
    else await store.reject(s);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось";
  } finally {
    busy.value = "";
  }
}
</script>

<template>
  <main class="page">
    <button class="link-back" @click="router.back()"><Icon name="back" :size="20" />Назад</button>
    <h1 class="page-title">Предложения</h1>
    <p v-if="store.loading && !store.list.length" class="sub pad">Загружаем…</p>
    <p v-else-if="!store.list.length" class="sub pad">Новых предложений нет.</p>
    <p v-if="error" class="err" role="alert">{{ error }}</p>

    <div v-for="s in store.list" :key="s.id" class="card" style="margin-top: 10px">
      <div style="font-weight: 600">{{ title(s) }}</div>
      <div class="faint">от {{ s.author }}, {{ new Date(s.created_at).toLocaleDateString("ru-RU") }}</div>
      <ul style="margin: 10px 0 0; padding-left: 18px; line-height: 1.5">
        <li v-for="(l, i) in lines(s)" :key="i" style="white-space: pre-wrap">{{ l }}</li>
      </ul>
      <div style="display: flex; gap: 8px; margin-top: 12px">
        <button class="btn" style="flex: 2" :disabled="busy === s.id" @click="run(s, true)">Принять</button>
        <button class="btn ghost" style="flex: 1" :disabled="busy === s.id" @click="run(s, false)">Отклонить</button>
      </div>
    </div>
  </main>
</template>
