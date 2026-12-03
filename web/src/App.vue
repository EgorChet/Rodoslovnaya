<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import ConfirmHost from "@/components/ConfirmHost.vue";
import PullRefresh from "@/components/PullRefresh.vue";
import { pullActive, pullHeld, pullOffset } from "@/shared/pull";
import Icon from "@/components/Icon.vue";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

const auth = useAuth();
const tree = useTree();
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

function splashDone() {
  (window as unknown as { __hideSplash?: () => void }).__hideSplash?.();
}
onMounted(() => {
  if (auth.signedIn) {
    void tree.load().finally(splashDone);
  } else splashDone();
});
watch(
  () => auth.signedIn,
  (ok) => {
    if (ok) void tree.load();
  },
);
</script>

<template>
  <main v-if="pageFailed" class="page">
    <h1 class="page-title">Не открылась страница</h1>
    <p class="sub" style="margin-bottom: 16px">Скорее всего, на телефоне осталась старая версия. Обновите её.</p>
    <button class="btn block" @click="hardReload">Обновить</button>
  </main>
  <div
    v-else
    :class="{ 'with-side': showTabs }"
    :style="pullActive ? { transform: `translateY(${pullOffset}px)`, transition: pullHeld ? 'none' : 'transform 320ms cubic-bezier(0.23, 1, 0.32, 1)' } : undefined"
  >
    <RouterView />
  </div>
  <ConfirmHost />
  <PullRefresh v-if="auth.signedIn" />
  <div v-if="showTabs" class="tabbar">
    <nav aria-label="Разделы">
      <RouterLink to="/"><Icon name="home" /><span>Главная</span></RouterLink>
      <RouterLink :to="`/tree/${encodeURIComponent(tree.rootId ?? '')}`" :class="{ on: route.name === 'tree' }"><Icon name="tree" /><span>Древо</span></RouterLink>
      <RouterLink to="/photos"><Icon name="photo" /><span>Фото</span></RouterLink>
      <RouterLink to="/timeline"><Icon name="clock" /><span>Лента</span></RouterLink>
      <RouterLink to="/more"><Icon name="more" /><span>Ещё</span></RouterLink>
    </nav>
  </div>
</template>
