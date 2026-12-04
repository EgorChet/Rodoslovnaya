<script setup lang="ts">
import { askConfirm } from "@/shared/confirm";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import { listHistory, type HistoryRow } from "@/shared/api";
import { describeChange } from "@/shared/changes";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

const router = useRouter();
const auth = useAuth();
const tree = useTree();
const rows = ref<HistoryRow[]>([]);
const loading = ref(true);
const error = ref("");
const busy = ref<number | null>(null);

async function load() {
  loading.value = true;
  try {
    rows.value = await listHistory(await auth.accessToken());
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось загрузить";
  } finally {
    loading.value = false;
  }
}
onMounted(load);
onMounted(() => window.addEventListener("rodoslovnaya:refresh", load));
onBeforeUnmount(() => window.removeEventListener("rodoslovnaya:refresh", load));

async function revert(r: HistoryRow) {
  if (!(await askConfirm("Отменить эту правку?", r.summary, "Да, отменить"))) return;
  busy.value = r.id;
  error.value = "";
  try {
    await tree.revert(r);
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось откатить";
  } finally {
    busy.value = null;
  }
}
type Kind = "edit" | "wed" | "add" | "del" | "merge" | "undo" | "other";
const KINDS: Record<Kind, { label: string; icon: string }> = {
  edit: { label: "Правка", icon: "edit" },
  wed: { label: "Брак", icon: "marriage" },
  add: { label: "Добавлен", icon: "plus" },
  del: { label: "Удалён", icon: "trash" },
  merge: { label: "Объединение", icon: "relation" },
  undo: { label: "Откат", icon: "back" },
  other: { label: "Изменение", icon: "clock" },
};
/** The kind comes from how the entry starts ("Правка: …", "Свадьба: …", "Добавлен(а) …"). */
function kindOf(r: HistoryRow): Kind {
  const t = r.summary;
  if (/^Откат/.test(t)) return "undo";
  if (/^Правка/.test(t)) return "edit";
  if (/^Свадьба/.test(t)) return "wed";
  if (/^Добавлен/.test(t)) return "add";
  if (/^Удалён/.test(t)) return "del";
  if (/^Объединение/.test(t)) return "merge";
  return "other";
}
/** The title without the "Правка: " lead, since the kind is already shown by the icon and colour. */
const titleOf = (r: HistoryRow) => r.summary.replace(/^(Правка|Свадьба|Объединение|Откат):\s*/, "");
function dayLabel(iso: string): string {
  const d = new Date(iso);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(new Date()) - start(d)) / 86400000);
  if (diff === 0) return "Сегодня";
  if (diff === 1) return "Вчера";
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
}
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
const groups = computed(() => {
  const out: { day: string; rows: HistoryRow[] }[] = [];
  for (const r of rows.value) {
    const day = dayLabel(r.created_at);
    const g = out[out.length - 1];
    if (g && g.day === day) g.rows.push(r);
    else out.push({ day, rows: [r] });
  }
  return out;
});
const blocksAll = (r: HistoryRow) => describeChange(r.before, r.after).length;
const blocks = (r: HistoryRow) => describeChange(r.before, r.after).slice(0, 4);
const when = (s: string) => new Date(s).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
</script>

<template>
  <main class="page narrow">
    <button class="link-back" @click="router.back()"><Icon name="back" :size="20" />Назад</button>
    <h1 class="page-title">История изменений</h1>
    <p class="sub" style="margin: -6px 0 12px">Кто и что менял в древе. {{ auth.isAdmin ? "Любую правку можно откатить." : "Откатывает только админ." }}</p>
    <p v-if="loading" class="sub pad">Загружаем…</p>
    <p v-else-if="!rows.length" class="sub pad">Пока изменений нет.</p>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <section v-for="g in groups" :key="g.day">
      <div class="section-title">{{ g.day }}</div>
      <article v-for="r in g.rows" :key="r.id" class="hist" :class="['k-' + kindOf(r), { rev: r.reverted }]">
        <span class="hist-ico"><Icon :name="KINDS[kindOf(r)].icon" :size="20" /></span>
        <div class="hist-body">
          <div class="hist-kind">{{ KINDS[kindOf(r)].label }}<span v-if="r.reverted"> · откатено</span></div>
          <div class="hist-title">{{ titleOf(r) }}</div>
          <div class="hist-meta">{{ r.actor }} · {{ timeOf(r.created_at) }}</div>
          <div v-for="(c, i) in blocks(r)" :key="i" class="chg">
            <b v-if="blocksAll(r) > 1 || (c.who !== 'Семья' && !r.summary.includes(c.who))">{{ c.who }}</b>
            <div v-for="(l, k) in c.lines" :key="k">{{ l }}</div>
          </div>
          <div class="hist-actions">
            <RouterLink v-if="r.person_id && tree.person(r.person_id)" :to="`/person/${encodeURIComponent(r.person_id)}`" class="mini-btn">Открыть</RouterLink>
            <button v-if="auth.isAdmin && r.before && !r.reverted" class="mini-btn danger" :disabled="busy === r.id" @click="revert(r)">Откатить</button>
          </div>
        </div>
      </article>
    </section>
  </main>
</template>
