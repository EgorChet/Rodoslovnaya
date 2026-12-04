<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { beginBusy, endBusy } from "@/shared/busy";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { diffTrees } from "@core/history";
import { buildQuestions, type Question } from "@core/quiz";
import Avatar from "@/components/Avatar.vue";
import DateField from "@/components/DateField.vue";
import QuizPerson from "@/components/QuizPerson.vue";
import Icon from "@/components/Icon.vue";
import { bornWord, diedWord, gw, plural } from "@/shared/format";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

const tree = useTree();
const auth = useAuth();
// while the quiz is open the person is in the middle of something: no automatic reload for an update
onMounted(beginBusy);
onBeforeUnmount(endBusy);
const router = useRouter();
const route = useRoute();
/** /quiz?person=ID asks only about that one person (and their marriages). */
const onlyPerson = computed(() => (typeof route.query.person === "string" ? route.query.person : ""));

// --- what the person already said "I don't know" to (kept on this device) ---
const SKIP_KEY = "rodoslovnaya.quiz.skip";
const SEEN_KEY = "rodoslovnaya.quiz.seen";
function readSkip(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SKIP_KEY) ?? "[]");
  } catch {
    return [];
  }
}
const skipped = ref<string[]>(readSkip());
function saveSkip() {
  try {
    localStorage.setItem(SKIP_KEY, JSON.stringify(skipped.value));
  } catch {
    /* private mode: keeps working until the page closes */
  }
}
const started = ref(false);
try {
  started.value = localStorage.getItem(SEEN_KEY) === "1";
} catch {
  /* ignore */
}
function begin() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* ignore */
  }
  started.value = true;
}

// --- the queue: rebuilt from the live tree, so every answer changes what comes next ---
const queue = computed<Question[]>(() => {
  if (!tree.tree || !tree.rootId) return [];
  const all = buildQuestions(tree.tree, tree.rootId).filter((q) => !skipped.value.includes(q.key));
  return onlyPerson.value ? all.filter((q) => q.personId === onlyPerson.value || q.partnerId === onlyPerson.value) : all;
});
const q = computed(() => queue.value[0]);
const closeLeft = computed(() => queue.value.filter((x) => x.dist <= 1).length);
const answered = ref(0);
const steps = ref(0); // answers and "don't know" together
const checkpointAt = ref(0);
const CHECKPOINT = 12;
const showCheckpoint = computed(() => steps.value > 0 && steps.value % CHECKPOINT === 0 && checkpointAt.value !== steps.value);
const person = computed(() => (q.value ? tree.person(q.value.personId) : undefined));
const partner = computed(() => (q.value?.partnerId ? tree.person(q.value.partnerId) : undefined));

const CIRCLE = (d: number) => (d <= 1 ? "Ближайшие родные" : d === 2 ? "Бабушки, дедушки, дяди, тёти" : "Более дальние родственники");

/** Every open question about the person at the top of the queue, except marriages (those have their own screen). */
const group = computed(() => (q.value && q.value.type !== "marriage" ? queue.value.filter((x) => x.personId === q.value!.personId && x.type !== "marriage") : []));

// --- the marriage question (the only one that is still asked on its own) ---
const date = ref("");
const dateError = ref("");
const busy = ref(false);
const error = ref("");
const fieldKey = ref(0);
watch(
  () => q.value?.key,
  () => {
    date.value = "";
    dateError.value = "";
    error.value = "";
    fieldKey.value++;
  },
  { immediate: true },
);
/** Years around a marriage, so it can be worked out. */
const hint = computed(() => {
  const cur = q.value;
  if (!cur || cur.type !== "marriage" || !cur.partnerId || !tree.tree) return "";
  const yr = (id?: string) => tree.person(id ?? "")?.birth?.date?.year;
  const first = (id: string) => tree.person(id)?.given.split(" ")[0] ?? "";
  const parts: string[] = [];
  if (yr(cur.personId)) parts.push(`${first(cur.personId)} ${bornWord(tree.person(cur.personId)?.sex).toLowerCase()} в ${yr(cur.personId)}`);
  if (yr(cur.partnerId)) parts.push(`${first(cur.partnerId)} в ${yr(cur.partnerId)}`);
  const common = tree.children(cur.personId).filter((c) => tree.parents(c).includes(cur.partnerId!)).map(yr).filter(Boolean).sort()[0];
  if (common) parts.push(`первый общий ребёнок в ${common}`);
  return parts.length ? `Для ориентира: ${parts.join(", ")}.` : "";
});
const canSave = computed(() => Boolean(q.value?.type === "marriage" && date.value && !dateError.value && !busy.value));

/** The last saved answer, so it can be taken back with one tap for a few seconds. */
const lastUndo = ref<{ change: { before: Record<string, unknown>; after: Record<string, unknown> }; personId: string } | null>(null);
let undoTimer: ReturnType<typeof setTimeout> | undefined;
async function undoLast() {
  const u = lastUndo.value;
  if (!u) return;
  lastUndo.value = null;
  clearTimeout(undoTimer);
  busy.value = true;
  try {
    await tree.undoChange("Откат ответа в квизе", u.personId, u.change);
    answered.value = Math.max(0, answered.value - 1);
    steps.value = Math.max(0, steps.value - 1);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось отменить";
  } finally {
    busy.value = false;
  }
}
/** The last "don't know" can be brought back right away. */
const lastSkipped = ref<string[][]>([]);
function backToSkipped() {
  const keys = lastSkipped.value.pop();
  if (!keys) return;
  skipped.value = skipped.value.filter((k) => !keys.includes(k));
  saveSkip();
  steps.value = Math.max(0, steps.value - 1);
}
async function save() {
  const cur = q.value;
  if (!cur || cur.type !== "marriage" || !cur.partnerId || !canSave.value) return;
  busy.value = true;
  error.value = "";
  const before = tree.snapshot();
  try {
    await tree.marriage(cur.personId, cur.partnerId, { date: date.value, divorced: tree.divorced(cur.personId, cur.partnerId) });
    answered.value++;
    steps.value++;
    rememberUndo(before, cur.personId);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось сохранить. Попробуйте ещё раз.";
  } finally {
    busy.value = false;
  }
}
function rememberUndo(before: ReturnType<typeof tree.snapshot>, personId: string) {
  const change = before && tree.tree ? diffTrees(before, tree.tree) : null;
  clearTimeout(undoTimer);
  lastUndo.value = change ? { change, personId } : null;
  undoTimer = setTimeout(() => (lastUndo.value = null), 9000);
}
/** The person screen saved: count the answers, remember what was left empty as "don't know", offer undo. */
function onSaved(r: { change: { before: Record<string, unknown>; after: Record<string, unknown> } | null; filled: number; skipKeys: string[] }) {
  answered.value += r.filled;
  steps.value++;
  if (r.skipKeys.length) {
    skipped.value = [...skipped.value, ...r.skipKeys];
    saveSkip();
  }
  clearTimeout(undoTimer);
  const pid = q.value?.personId ?? "";
  lastUndo.value = r.change ? { change: r.change, personId: pid } : null;
  undoTimer = setTimeout(() => (lastUndo.value = null), 9000);
}
function onSkipAll(keys: string[]) {
  skipped.value = [...skipped.value, ...keys];
  lastSkipped.value.push(keys);
  saveSkip();
  steps.value++;
}
/** "Don't know": remember it and go on. Nothing is written to the tree. */
function dunno() {
  if (!q.value) return;
  skipped.value = [...skipped.value, q.value.key];
  lastSkipped.value.push([q.value.key]);
  saveSkip();
  steps.value++;
}
function resetSkipped() {
  skipped.value = [];
  saveSkip();
}
</script>

<template>
  <main class="page narrow">
    <button class="link-back" @click="router.back()"><Icon name="back" :size="20" />Назад</button>
    <h1 class="page-title">Заполним древо</h1>

    <!-- intro: says clearly that skipping is fine -->
    <template v-if="!started">
      <div class="card" style="line-height: 1.55">
        <p style="margin: 0 0 10px">Я буду задавать короткие вопросы о ваших родных, <b>сначала о самых близких</b>. Ответы сразу попадают в древо.</p>
        <p class="quiz-note" style="margin: 0">Не знаете или не уверены? <b>Оставьте поле пустым и нажмите «Не знаю»</b>, и идите дальше. Это нормально, угадывать не нужно.</p>
      </div>
      <button class="btn block" style="margin-top: 16px" @click="begin">Начать</button>
    </template>

    <template v-else-if="tree.tree">
      <div v-if="showCheckpoint" class="card" style="text-align: center">
        <h2 style="margin: 0 0 8px">Отлично! Уже {{ answered }} {{ plural(answered, "ответ", "ответа", "ответов") }}</h2>
        <p style="margin: 0 0 14px; line-height: 1.5">Вопросы не кончаются, пока в древе есть пробелы, поэтому можно остановиться, когда захочется. Всё сохранено.</p>
        <button class="btn block" @click="checkpointAt = steps">Продолжить</button>
        <RouterLink :to="`/tree/${encodeURIComponent(tree.rootId ?? '')}`" class="btn ghost block" style="margin-top: 8px">Хватит на сегодня</RouterLink>
      </div>
      <div v-else-if="q && person" :key="q.key">
        <div class="quiz-progress">
          <span>{{ CIRCLE(q.dist) }}</span>
          <span v-if="closeLeft">Осталось у близких: {{ closeLeft }}</span>
          <span v-else>Близкие закончились</span>
        </div>

        <!-- a person: all their questions on one screen -->
        <div v-if="q.type !== 'marriage'" class="card quiz-card">
          <QuizPerson :key="q.personId" :person-id="q.personId" :questions="group" @saved="onSaved" @skip-all="onSkipAll" />
        </div>

        <!-- a marriage: its own question -->
        <div v-else class="card quiz-card">
          <div class="quiz-who">
            <Avatar :person="person" big />
            <div class="main">
              <div class="name">{{ tree.name(person.id) }}</div>
              <div class="meta">{{ tree.relation(person.id) || "Родственник" }}<span v-if="tree.years(person.id)"> · {{ tree.years(person.id) }}</span></div>
            </div>
          </div>
          <h2 class="quiz-q">Когда поженились {{ tree.name(person.id) }} и {{ partner ? tree.name(partner.id) : "" }}?</h2>
          <DateField :key="fieldKey" v-model="date" label="Дата" @error="(m) => (dateError = m)" />
          <p class="faint" style="margin: 2px 0 0">Не уверены в дате? Выберите «примерно».</p>
          <p v-if="hint" class="quiz-hint">{{ hint }}</p>
          <p v-if="error" class="err">{{ error }}</p>
          <button class="btn block" style="margin-top: 14px" :disabled="!canSave" @click="save">{{ busy ? "Сохраняем…" : "Сохранить и дальше" }}</button>
          <button class="btn ghost block quiz-dunno" :disabled="busy" @click="dunno">Не знаю, дальше</button>
        </div>
        <button v-if="lastSkipped.length" class="link-back" style="margin-left: 4px" @click="backToSkipped">← Вернуться к вопросу, который пропустили</button>
        <p class="quiz-note" style="margin: 10px 4px 0">Не уверены? Оставьте поле пустым или нажмите «Не знаю». Это нормально.</p>
        <div class="quiz-foot">
          <span>Ответили: {{ answered }}</span>
          <span v-if="skipped.length">Пропущено: {{ skipped.length }}</span>
        </div>
        <button v-if="skipped.length" class="btn ghost block" style="margin-top: 8px" @click="resetSkipped">Вернуть пропущенные вопросы</button>
      </div>

      <div v-else class="card" style="text-align: center">
        <h2 style="margin: 0 0 8px">{{ answered ? "Спасибо!" : "Пока вопросов нет" }}</h2>
        <p style="margin: 0 0 14px; line-height: 1.5">
          {{ answered ? `Вы ответили на ${answered} ${plural(answered, "вопрос", "вопроса", "вопросов")}. Всё уже в древе.` : "У близких родных всё заполнено." }}
          <template v-if="skipped.length"> Вы пропустили вопросов: {{ skipped.length }}.</template>
        </p>
        <RouterLink :to="`/tree/${encodeURIComponent(tree.rootId ?? '')}`" class="btn block">Открыть древо</RouterLink>
        <button v-if="skipped.length" class="btn ghost block" style="margin-top: 8px" @click="resetSkipped">Спросить пропущенное ещё раз</button>
      </div>
    </template>
    <p v-else class="sub">Загружаем древо…</p>

    <div v-if="lastUndo" class="quiz-undo" role="status">
      <span>Сохранено</span>
      <button @click="undoLast">Отменить</button>
    </div>
  </main>
</template>

<style scoped>
.quiz-progress { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; color: var(--text-muted); margin: 0 4px 8px; }
.quiz-card { padding: 16px; }
.quiz-who { display: flex; align-items: center; gap: 12px; }
.quiz-who .name { font-weight: 600; font-size: 17px; }
.quiz-who .meta { font-size: 13px; color: var(--text-muted); }
.quiz-q { font-family: var(--font-name); font-size: 22px; line-height: 1.3; margin: 16px 0 12px; }
.quiz-yn { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 6px; }
.quiz-dunno { margin-top: 8px; }
.quiz-note { color: var(--text-muted); font-size: 15px; line-height: 1.45; }
.quiz-hint { margin: 8px 0 0; padding: 8px 10px; border-radius: 10px; background: var(--surface-alt); color: var(--text-muted); font-size: 14px; line-height: 1.4; }
.quiz-undo { position: fixed; left: 12px; right: 12px; bottom: calc(var(--tab-h) + var(--safe-b) + 12px); max-width: 520px; margin: 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 8px 8px 16px; border-radius: 14px; background: var(--text); color: var(--bg); font-weight: 600; z-index: 60; box-shadow: var(--shadow); }
.quiz-undo button { min-height: 40px; padding: 0 16px; border-radius: 10px; background: var(--accent); color: var(--accent-ink); font-weight: 700; }
.quiz-foot { display: flex; gap: 16px; margin: 12px 4px 0; color: var(--text-muted); font-size: 14px; }
</style>
