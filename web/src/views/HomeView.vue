<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { ancestorDepth, upcomingDates } from "@core/events";
import { buildQuestions } from "@core/quiz";
import Icon from "@/components/Icon.vue";
import Loader from "@/components/Loader.vue";
import PersonRow from "@/components/PersonRow.vue";
import { listHistory, type HistoryRow } from "@/shared/api";
import { describeChange, entryKind, entryTitle } from "@/shared/changes";
import { daysText, plural } from "@/shared/format";
import { applyZoom, hasChosenZoom, markAsked, wasAsked } from "@/shared/textsize";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

const tree = useTree();
const auth = useAuth();
const query = ref("");
const HINT_KEY = "rodoslovnaya.hint.seen";
const hintSeen = ref(readHint());
function readHint(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === "1";
  } catch {
    return false;
  }
}
function closeHint() {
  hintSeen.value = true;
  try {
    localStorage.setItem(HINT_KEY, "1");
  } catch {
    /* ignore */
  }
}

const recent = ref<HistoryRow[]>([]);
async function loadRecent() {
  if (auth.demo) return;
  try {
    recent.value = (await listHistory(await auth.accessToken(), 6)).filter((h) => !h.reverted).slice(0, 4);
  } catch {
    recent.value = [];
  }
}
onMounted(loadRecent);
onMounted(() => window.addEventListener("rodoslovnaya:refresh", loadRecent));
onBeforeUnmount(() => window.removeEventListener("rodoslovnaya:refresh", loadRecent));
const NEWS_LABEL: Record<string, string> = { edit: "Правка", wed: "Брак", split: "Развод", add: "Добавлен", del: "Удалён", merge: "Объединение", undo: "Откат", other: "Изменение" };
/** The first one or two lines of what changed ("Место рождения: пусто → Москва"). */
const newsLines = (h: HistoryRow) => describeChange(h.before, h.after).flatMap((c) => c.lines).slice(0, 2);
function when(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) + ", " + d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}
const quizCount = computed(() => (tree.tree && tree.rootId ? buildQuestions(tree.tree, tree.rootId).filter((q) => q.dist <= 2 && !skippedKeys().includes(q.key)).length : 0));
function skippedKeys(): string[] {
  try {
    return JSON.parse(localStorage.getItem("rodoslovnaya.quiz.skip") ?? "[]");
  } catch {
    return [];
  }
}
/** One gentle question for relatives over 65 who have not picked a text size: "make text bigger?" */
const askSize = ref(false);
const meAge = computed(() => {
  const y = tree.person(tree.rootId ?? "")?.birth?.date?.year;
  return y ? new Date().getFullYear() - y : 0;
});
watch(
  () => [tree.tree, meAge.value],
  () => {
    askSize.value = !auth.demo && meAge.value >= 65 && !hasChosenZoom() && !wasAsked();
  },
  { immediate: true },
);
function sizeAnswer(bigger: boolean) {
  if (bigger) applyZoom("1.18");
  markAsked();
  askSize.value = false;
}
const meNoPhoto = computed(() => !auth.demo && tree.rootId && !tree.person(tree.rootId)?.avatar);

const results = computed(() => tree.search(query.value));
const upcoming = computed(() => (tree.tree ? upcomingDates(tree.tree, new Date(), 45).slice(0, 8) : []));
const generations = computed(() => (tree.tree && tree.rootId ? ancestorDepth(tree.tree, tree.rootId) : 0));

const KIND: Record<string, string> = { birth: "день рождения", "death-anniversary": "годовщина смерти", marriage: "годовщина свадьбы" };
function label(u: (typeof upcoming.value)[number]): string {
  const base = u.kind === "birth" && !u.alive ? "день рождения (в памяти)" : KIND[u.kind];
  const years = u.years !== undefined && u.years > 0 ? `, ${u.years} ${plural(u.years, "год", "года", "лет")}` : "";
  return `${base}${years}`;
}
</script>

<template>
  <main class="page">
    <h1 class="page-title">Родословная</h1>
    <p v-if="auth.demo" class="faint" style="margin: -8px 4px 12px">Демо: выдуманная семья. Войдите по паролю, чтобы увидеть настоящее древо.</p>

    <div v-if="!hintSeen && !auth.demo" class="card" style="margin-bottom: 12px">
      <div style="font-weight: 600">Добро пожаловать!</div>
      <p style="margin: 6px 0 10px; line-height: 1.5">Здесь семейное древо. Найдите человека, откройте его страницу и добавьте то, что знаете: даты, места, рассказы.</p>
      <div style="display: flex; gap: 8px">
        <RouterLink to="/help" class="btn" style="flex: 1" @click="closeHint">Как пользоваться</RouterLink>
        <button class="btn ghost" @click="closeHint">Понятно</button>
      </div>
    </div>

    <label class="search">
      <Icon name="search" :size="20" />
      <input v-model="query" type="search" placeholder="Найти человека" enterkeyhint="search" autocapitalize="off" autocomplete="off" />
    </label>

    <template v-if="query.trim()">
      <div class="section-title">Найдено: {{ results.length }}</div>
      <PersonRow v-for="p in results" :id="p.id" :key="p.id" relation />
      <p v-if="!results.length" class="sub pad">Никого не нашли. Попробуйте часть фамилии.</p>
    </template>

    <template v-else>
      <Loader v-if="tree.loading && !tree.tree" />
      <div v-else-if="tree.error && !tree.tree" class="card" style="margin-top: 14px">
        <p class="err" style="margin: 0 0 10px">{{ tree.error }}</p>
        <button class="btn ghost" @click="tree.load()">Повторить</button>
      </div>

      <template v-else-if="tree.tree">
        <div class="home-cols">
        <div class="home-col">
        <div v-if="askSize" class="card" style="margin-bottom: 8px">
          <b>Сделать текст крупнее?</b>
          <p style="margin: 6px 0 10px; line-height: 1.45">Так читать удобнее. Потом можно поменять в разделе «Ещё».</p>
          <div style="display: flex; gap: 8px">
            <button class="btn" style="flex: 1" @click="sizeAnswer(true)">Да, крупнее</button>
            <button class="btn ghost" style="flex: 1" @click="sizeAnswer(false)">Нет, как есть</button>
          </div>
        </div>
        <div class="section-title">Это вы</div>
        <PersonRow v-if="tree.rootId" :id="tree.rootId" />
        <p class="faint" style="margin: 10px 4px 0">В древе {{ tree.count }} {{ plural(tree.count, "человек", "человека", "человек") }}, {{ generations }} {{ plural(generations, "поколение", "поколения", "поколений") }} предков.</p>

        <RouterLink v-if="meNoPhoto" :to="`/person/${encodeURIComponent(tree.rootId ?? '')}`" class="card" style="display: flex; align-items: center; gap: 12px; margin-top: 12px">
          <Icon name="camera" :size="24" />
          <span><b>Добавьте своё фото</b><br /><span class="faint">Откройте свою страницу и нажмите на камеру на кружке.</span></span>
        </RouterLink>

        <div class="home-actions">
          <RouterLink :to="`/tree/${encodeURIComponent(tree.rootId ?? '')}`" class="btn"><Icon name="tree" :size="20" />Древо</RouterLink>
          <RouterLink to="/photos" class="btn ghost"><Icon name="photo" :size="20" />Фото</RouterLink>
          <RouterLink to="/timeline" class="btn ghost"><Icon name="clock" :size="20" />Лента</RouterLink>
        </div>

        <RouterLink v-if="!auth.demo && quizCount" to="/quiz" class="card quiz-teaser">
          <span class="menu-ico"><Icon name="check" :size="22" /></span>
          <span class="main">
            <span class="name">Помогите заполнить древо</span>
            <span class="meta">{{ quizCount }} {{ plural(quizCount, "вопрос", "вопроса", "вопросов") }} о близких родных. Не знаете, пропустите.</span>
          </span>
          <span class="chev"><Icon name="chevron" :size="18" /></span>
        </RouterLink>

        <template v-if="recent.length">
          <div class="section-title">Что нового</div>
          <RouterLink v-for="h in recent" :key="h.id" :to="h.person_id ? `/person/${encodeURIComponent(h.person_id)}` : '/history'" class="card news">
            <div class="news-kind" :class="'k-' + entryKind(h)">{{ NEWS_LABEL[entryKind(h)] }}</div>
            <div class="news-title">{{ entryTitle(h) }}</div>
            <div v-for="(l, i) in newsLines(h)" :key="i" class="news-line">{{ l }}</div>
            <div class="faint">{{ h.actor }} · {{ when(h.created_at) }}</div>
          </RouterLink>
          <RouterLink to="/history" class="link-back" style="margin-left: 4px">Вся история изменений</RouterLink>
        </template>
        </div>
        <div class="home-col">
        <div v-if="upcoming.length" class="section-title">Ближайшие даты</div>
        <PersonRow v-for="(u, i) in upcoming" :id="u.personIds[0]" :key="i" :extra="`${daysText(u.inDays)}: ${label(u)}`" />

        </div>
        </div>
      </template>
    </template>
  </main>
</template>
