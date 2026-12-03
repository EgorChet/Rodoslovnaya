<script setup lang="ts">
import { askConfirm } from "@/shared/confirm";
import { onBeforeUnmount, onMounted, ref } from "vue";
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
    <div v-for="r in rows" :key="r.id" class="card" style="margin-top: 8px">
      <div style="font-weight: 600" :style="{ textDecoration: r.reverted ? 'line-through' : 'none' }">{{ r.summary }}</div>
      <div class="faint">{{ r.actor }}, {{ when(r.created_at) }}<span v-if="r.reverted"> · откатено</span></div>
      <div v-for="(c, i) in blocks(r)" :key="i" class="chg">
        <b v-if="blocksAll(r) > 1 || (c.who !== 'Семья' && !r.summary.includes(c.who))">{{ c.who }}</b>
        <div v-for="(l, k) in c.lines" :key="k">{{ l }}</div>
      </div>
      <div style="display: flex; gap: 8px; margin-top: 8px">
        <RouterLink v-if="r.person_id && tree.person(r.person_id)" :to="`/person/${encodeURIComponent(r.person_id)}`" class="btn ghost" style="min-height: 40px">Открыть человека</RouterLink>
        <button v-if="auth.isAdmin && r.before && !r.reverted" class="btn danger" style="min-height: 40px" :disabled="busy === r.id" @click="revert(r)">Откатить</button>
      </div>
    </div>
  </main>
</template>
