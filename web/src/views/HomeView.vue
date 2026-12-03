<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { ancestorDepth, upcomingDates } from "@core/events";
import Icon from "@/components/Icon.vue";
import Loader from "@/components/Loader.vue";
import PersonRow from "@/components/PersonRow.vue";
import { listHistory, type HistoryRow } from "@/shared/api";
import { daysText, plural } from "@/shared/format";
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
onMounted(async () => {
  if (auth.demo) return;
  try {
    recent.value = (await listHistory(await auth.accessToken(), 6)).filter((h) => !h.reverted).slice(0, 4);
  } catch {
    recent.value = [];
  }
});
function when(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) + ", " + d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}
const gaps = computed(() => {
  if (!tree.tree || !tree.rootId) return [];
  const out: { id: string; what: string }[] = [];
  const seen = new Set<string>();
  const walk = (id: string, depth: number) => {
    if (depth > 4 || seen.has(id)) return;
    seen.add(id);
    const p = tree.person(id);
    if (!p) return;
    if (depth > 0 && !p.birth?.date) out.push({ id, what: "нет даты рождения" });
    else if (depth > 0 && !p.birth?.place) out.push({ id, what: "нет места рождения" });
    const [f, m] = tree.fatherMother(id);
    if (f) walk(f, depth + 1);
    if (m) walk(m, depth + 1);
  };
  walk(tree.rootId, 0);
  return out.slice(0, 4);
});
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
      <div v-else-if="tree.error" class="card" style="margin-top: 14px">
        <p class="err" style="margin: 0 0 10px">{{ tree.error }}</p>
        <button class="btn ghost" @click="tree.load()">Повторить</button>
      </div>

      <template v-else-if="tree.tree">
        <div class="home-cols">
        <div class="home-col">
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

        </div>
        <div class="home-col">
        <div v-if="upcoming.length" class="section-title">Ближайшие даты</div>
        <PersonRow v-for="(u, i) in upcoming" :id="u.personIds[0]" :key="i" :extra="`${daysText(u.inDays)}: ${label(u)}`" />

        <template v-if="gaps.length && !auth.demo">
          <div class="section-title">Помогите дополнить</div>
          <PersonRow v-for="g in gaps" :id="g.id" :key="g.id" :extra="g.what" />
        </template>

        <template v-if="recent.length">
          <div class="section-title">Что нового</div>
          <RouterLink v-for="h in recent" :key="h.id" :to="h.person_id ? `/person/${encodeURIComponent(h.person_id)}` : '/history'" class="card news">
            <div>{{ h.summary }}</div>
            <div class="faint">{{ h.actor }} · {{ when(h.created_at) }}</div>
          </RouterLink>
          <RouterLink to="/history" class="link-back" style="margin-left: 4px">Вся история изменений</RouterLink>
        </template>
        </div>
        </div>
      </template>
    </template>
  </main>
</template>
