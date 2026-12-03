<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import { useAuth } from "@/stores/auth";
import { useSuggestions } from "@/stores/suggestions";
import { useTree } from "@/stores/tree";

const auth = useAuth();
const tree = useTree();
const suggestions = useSuggestions();
const route = useRoute();
const router = useRouter();

// A page file that fails to load (old cache, bad network) must not leave a blank screen.
const pageFailed = ref(false);
router.onError(() => (pageFailed.value = true));
router.afterEach(() => (pageFailed.value = false));
async function hardReload() {
  try {
    for (const k of await caches.keys()) await caches.delete(k);
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
  } catch {
    /* ignore */
  }
  location.reload();
}

const showTabs = computed(() => auth.signedIn && route.name !== "login" && route.name !== "who");

onMounted(() => {
  if (auth.signedIn) {
    void tree.load();
    void suggestions.load();
  }
});
watch(
  () => auth.signedIn,
  (ok) => {
    if (ok) {
      void tree.load();
      void suggestions.load();
    }
  },
);
</script>

<template>
  <main v-if="pageFailed" class="page">
    <h1 class="page-title">Не открылась страница</h1>
    <p class="sub" style="margin-bottom: 16px">Скорее всего, на телефоне осталась старая версия. Обновите её.</p>
    <button class="btn block" @click="hardReload">Обновить</button>
  </main>
  <RouterView v-else />
  <div v-if="showTabs" class="tabbar">
    <nav aria-label="Разделы">
      <RouterLink to="/"><Icon name="home" /><span>Главная</span></RouterLink>
      <RouterLink :to="`/tree/${encodeURIComponent(tree.rootId ?? '')}`" :class="{ on: route.name === 'tree' }"><Icon name="tree" /><span>Древо</span></RouterLink>
      <RouterLink to="/timeline"><Icon name="clock" /><span>Лента</span></RouterLink>
      <RouterLink to="/more"><Icon name="more" /><span>Ещё</span></RouterLink>
    </nav>
  </div>
</template>
