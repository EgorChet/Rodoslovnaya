<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { ancestorDepth, upcomingDates } from "@core/events";
import Icon from "@/components/Icon.vue";
import Loader from "@/components/Loader.vue";
import PersonRow from "@/components/PersonRow.vue";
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
        <div class="section-title">Это вы</div>
        <PersonRow v-if="tree.rootId" :id="tree.rootId" />
        <p class="faint" style="margin: 10px 4px 0">В древе {{ tree.count }} {{ plural(tree.count, "человек", "человека", "человек") }}, {{ generations }} {{ plural(generations, "поколение", "поколения", "поколений") }} предков.</p>

        <RouterLink :to="`/tree/${encodeURIComponent(tree.rootId ?? '')}`" class="btn block" style="margin-top: 16px"><Icon name="tree" :size="20" />Открыть древо</RouterLink>

        <div v-if="upcoming.length" class="section-title">Ближайшие даты</div>
        <PersonRow v-for="(u, i) in upcoming" :id="u.personIds[0]" :key="i" :extra="`${daysText(u.inDays)}: ${label(u)}`" />
      </template>
    </template>
  </main>
</template>
