<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { beginBusy, endBusy } from "@/shared/busy";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { diffTrees } from "@core/history";
import { buildQuestions, suggestPlaces, type Question } from "@core/quiz";
import Avatar from "@/components/Avatar.vue";
import DateField from "@/components/DateField.vue";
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

// --- answer fields ---
const date = ref("");
const dateError = ref("");
const place = ref("");
const given = ref("");
const surname = ref("");
const busy = ref(false);
const error = ref("");
const fieldKey = ref(0); // changes with every question so the date field starts empty

watch(
  () => q.value?.key,
  () => {
    date.value = "";
    dateError.value = "";
    place.value = "";
    given.value = "";
    error.value = "";
    fieldKey.value++;
    if (q.value && (q.value.type === "father" || q.value.type === "mother")) {
      const c = tree.person(q.value.personId);
      surname.value = q.value.type === "father" && c ? c.surname.replace(/(а|ая)$/, "") : "";
    } else surname.value = "";
  },
  { immediate: true },
);

/** Places taken from this person's own relatives first (Syktyvkar, not Paris, if their family is from Syktyvkar). */
const frequentPlaces = computed(() => {
  if (!tree.tree || !q.value) return [];
  const seen = new Set<string>();
  const out: { label: string; value: string }[] = [];
  for (const full of suggestPlaces(tree.tree, q.value.personId, 14)) {
    const label = full.split(",")[0].trim();
    const key = label.toLowerCase();
    if (!label || seen.has(key) || ["россия", "ссср", "российская империя"].includes(key)) continue;
    seen.add(key);
    out.push({ label, value: full });
  }
  return out.slice(0, 6);
});

/** A short reminder of what is already known around this question, so the answer can be worked out ("parents were born in 1961"). */
const hint = computed(() => {
  const cur = q.value;
  if (!cur || !tree.tree) return "";
  const yr = (id?: string) => tree.person(id ?? "")?.birth?.date?.year;
  const first = (id: string) => tree.person(id)?.given.split(" ")[0] ?? "";
  const bornOf = (id: string) => bornWord(tree.person(id)?.sex).toLowerCase();
  const parts: string[] = [];
  if (cur.type === "birth") {
    const [f, m] = tree.fatherMother(cur.personId);
    if (yr(f)) parts.push(`отец родился в ${yr(f)}`);
    if (yr(m)) parts.push(`мать в ${yr(m)}`);
    for (const s of tree.siblings(cur.personId).filter((x) => yr(x)).slice(0, 2)) parts.push(`${first(s)} (брат или сестра) в ${yr(s)}`);
    const kid = tree.children(cur.personId).map(yr).filter(Boolean).sort()[0];
    if (kid) parts.push(`старший ребёнок в ${kid}`);
  } else if (cur.type === "death") {
    const b = yr(cur.personId);
    if (b) parts.push(`${bornOf(cur.personId)} в ${b}`);
    const kid = tree.children(cur.personId).map(yr).filter(Boolean).sort().pop();
    if (kid) parts.push(`младший ребёнок родился в ${kid}`);
  } else if (cur.type === "marriage" && cur.partnerId) {
    if (yr(cur.personId)) parts.push(`${first(cur.personId)} ${bornOf(cur.personId)} в ${yr(cur.personId)}`);
    if (yr(cur.partnerId)) parts.push(`${first(cur.partnerId)} в ${yr(cur.partnerId)}`);
    const common = tree.children(cur.personId).filter((c) => tree.parents(c).includes(cur.partnerId!)).map(yr).filter(Boolean).sort()[0];
    if (common) parts.push(`первый общий ребёнок в ${common}`);
  }
  return parts.length ? `Для ориентира: ${parts.join(", ")}.` : "";
});

const canSave = computed(() => {
  const t = q.value?.type;
  if (!t || busy.value) return false;
  if (t === "birth" || t === "death" || t === "marriage") return Boolean(date.value) && !dateError.value;
  if (t === "place") return place.value.trim().length > 1;
  if (t === "father" || t === "mother") return given.value.trim().length > 1;
  return false;
});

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
const lastSkipped = ref<string[]>([]);
function backToSkipped() {
  const key = lastSkipped.value.pop();
  if (!key) return;
  skipped.value = skipped.value.filter((k) => k !== key);
  saveSkip();
  steps.value = Math.max(0, steps.value - 1);
}
async function save() {
  const cur = q.value;
  if (!cur || !canSave.value) return;
  busy.value = true;
  error.value = "";
  const before = tree.snapshot();
  try {
    if (cur.type === "birth") await tree.patch(cur.personId, { birthDate: date.value });
    else if (cur.type === "death") await tree.patch(cur.personId, { deathDate: date.value, deceased: true });
    else if (cur.type === "place") await tree.patch(cur.personId, { birthPlace: place.value.trim() });
    else if (cur.type === "marriage" && cur.partnerId) await tree.marriage(cur.personId, cur.partnerId, { date: date.value, divorced: tree.divorced(cur.personId, cur.partnerId) });
    else if (cur.type === "father" || cur.type === "mother") await tree.addRelative(cur.personId, cur.type, { given: given.value.trim(), surname: surname.value.trim() });
    answered.value++;
    steps.value++;
    const change = before && tree.tree ? diffTrees(before, tree.tree) : null;
    clearTimeout(undoTimer);
    lastUndo.value = change ? { change, personId: cur.personId } : null;
    undoTimer = setTimeout(() => (lastUndo.value = null), 9000);
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось сохранить. Попробуйте ещё раз.";
  } finally {
    busy.value = false;
  }
}
/** "Don't know": remember it and go on. Nothing is written to the tree. */
function dunno() {
  if (!q.value) return;
  skipped.value = [...skipped.value, q.value.key];
  lastSkipped.value.push(q.value.key);
  saveSkip();
  steps.value++;
}
async function isAlive(yes: boolean) {
  const cur = q.value;
  if (!cur) return;
  if (yes) {
    dunno(); // nothing to record: simply do not ask again
    return;
  }
  busy.value = true;
  try {
    await tree.patch(cur.personId, { deceased: true });
    answered.value++;
    steps.value++;
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось сохранить";
  } finally {
    busy.value = false;
  }
}
function resetSkipped() {
  skipped.value = [];
  saveSkip();
}

const QTEXT = (type: string, sex?: string): string =>
  ({
    birth: `Когда ${bornWord(sex).toLowerCase()}`,
    alive: `${gw(sex, "Жив", "Жива", "Жив(а)")} ли сейчас`,
    death: `Когда ${diedWord(sex).toLowerCase()}`,
    place: `Где ${bornWord(sex).toLowerCase()}`,
    father: "Как зовут отца",
    mother: "Как зовут мать",
  })[type] ?? "";
</script>

<template>
  <main class="page narrow">
    <button class="link-back" @click="router.back()"><Icon name="back" :size="20" />Назад</button>
    <h1 class="page-title">Заполним древо</h1>

    <!-- intro: says clearly that skipping is fine -->
    <template v-if="!started">
      <div class="card" style="line-height: 1.55">
        <p style="margin: 0 0 10px">Я буду задавать короткие вопросы о ваших родных, <b>сначала о самых близких</b>. Ответы сразу попадают в древо.</p>
        <p class="quiz-note" style="margin: 0">Не знаете или не уверены? <b>Нажмите «Не знаю, дальше»</b> и идите к следующему вопросу. Это нормально, угадывать не нужно.</p>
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

        <div class="card quiz-card">
          <div class="quiz-who">
            <Avatar :person="person" big />
            <div class="main">
              <div class="name">{{ tree.name(person.id) }}</div>
              <div class="meta">{{ tree.relation(person.id) || "Родственник" }}<span v-if="tree.years(person.id)"> · {{ tree.years(person.id) }}</span></div>
            </div>
          </div>

          <h2 class="quiz-q">
            <template v-if="q.type === 'marriage'">Когда поженились {{ tree.name(person.id) }} и {{ partner ? tree.name(partner.id) : "" }}?</template>
            <template v-else-if="q.type === 'alive'">{{ QTEXT("alive", person.sex) }} {{ tree.name(person.id) }}?</template>
            <template v-else>{{ QTEXT(q.type, person.sex) }} {{ tree.name(person.id) }}?</template>
          </h2>

          <!-- by question type -->
          <DateField v-if="q.type === 'birth' || q.type === 'death' || q.type === 'marriage'" :key="fieldKey" v-model="date" label="Дата" @error="(m) => (dateError = m)" />
          <p v-if="q.type === 'birth' || q.type === 'death' || q.type === 'marriage'" class="faint" style="margin: 2px 0 0">Не уверены в дате? Выберите «примерно».</p>
          <p v-if="hint" class="quiz-hint">{{ hint }}</p>

          <template v-if="q.type === 'place'">
            <input v-model="place" class="input" maxlength="120" autocomplete="off" placeholder="Город, село" />
            <div v-if="frequentPlaces.length" class="tag-chips">
              <button v-for="pl in frequentPlaces" :key="pl.value" type="button" class="chip-btn" @click="place = pl.value">{{ pl.label }}</button>
            </div>
          </template>

          <template v-if="q.type === 'father' || q.type === 'mother'">
            <label class="label">Имя и отчество</label>
            <input v-model="given" class="input" maxlength="80" autocomplete="off" placeholder="Например: Иван Петрович" />
            <label class="label">Фамилия</label>
            <input v-model="surname" class="input" maxlength="80" autocomplete="off" />
          </template>

          <div v-if="q.type === 'alive'" class="quiz-yn">
            <button class="btn" :disabled="busy" @click="isAlive(true)">{{ gw(person?.sex, "Да, жив", "Да, жива", "Да, жив(а)") }}</button>
            <button class="btn ghost" :disabled="busy" @click="isAlive(false)">{{ gw(person?.sex, "Нет, умер", "Нет, умерла", "Нет, умер(ла)") }}</button>
          </div>

          <p v-if="error" class="err">{{ error }}</p>

          <button v-if="q.type !== 'alive'" class="btn block" style="margin-top: 14px" :disabled="!canSave" @click="save">{{ busy ? "Сохраняем…" : "Сохранить и дальше" }}</button>
          <button class="btn ghost block quiz-dunno" :disabled="busy" @click="dunno">Не знаю, дальше</button>
        </div>
        <button v-if="lastSkipped.length" class="link-back" style="margin-left: 4px" @click="backToSkipped">← Вернуться к вопросу, который пропустили</button>
        <p class="quiz-note" style="margin: 10px 4px 0">Не уверены? Просто нажмите «Не знаю, дальше». Это нормально.</p>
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
