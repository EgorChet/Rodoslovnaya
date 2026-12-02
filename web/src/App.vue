<script setup lang="ts">
import { computed, onMounted, watch } from "vue";
import { RouterLink, RouterView, useRoute } from "vue-router";
import Icon from "@/components/Icon.vue";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

const auth = useAuth();
const tree = useTree();
const route = useRoute();

const showTabs = computed(() => auth.signedIn && route.name !== "login" && route.name !== "who");

onMounted(() => {
  if (auth.signedIn) void tree.load();
});
watch(
  () => auth.signedIn,
  (ok) => {
    if (ok) void tree.load();
  },
);
</script>

<template>
  <RouterView v-slot="{ Component }">
    <Transition name="fade" appear><component :is="Component" /></Transition>
  </RouterView>
  <div v-if="showTabs" class="tabbar">
    <nav aria-label="Разделы">
      <RouterLink to="/"><Icon name="home" /><span>Главная</span></RouterLink>
      <RouterLink :to="`/tree/${encodeURIComponent(tree.rootId ?? '')}`" :class="{ on: route.name === 'tree' }"><Icon name="tree" /><span>Древо</span></RouterLink>
      <RouterLink to="/timeline"><Icon name="clock" /><span>Лента</span></RouterLink>
      <RouterLink to="/more"><Icon name="more" /><span>Ещё</span></RouterLink>
    </nav>
  </div>
</template>
