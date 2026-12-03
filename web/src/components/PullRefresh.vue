<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/**
 * Pull the page down from the very top to refresh it (an installed iPhone app has no browser pull-to-refresh).
 * Reloads the tree, tells open screens to reload their lists, and checks whether a new version is out.
 */
const tree = useTree();
const auth = useAuth();
const offset = ref(0);
const refreshing = ref(false);
const THRESHOLD = 64;
let startY = 0;
let pulling = false;

const modalOpen = () => Boolean(document.querySelector(".sheet-back, .viewer, .av-lb, .lightbox"));

function start(e: TouchEvent) {
  if (refreshing.value || e.touches.length !== 1 || window.scrollY > 0 || modalOpen()) return;
  startY = e.touches[0].clientY;
  pulling = true;
}
function move(e: TouchEvent) {
  if (!pulling) return;
  if (window.scrollY > 0) {
    pulling = false;
    offset.value = 0;
    return;
  }
  const dy = e.touches[0].clientY - startY;
  offset.value = dy > 0 ? Math.min(96, dy * 0.45) : 0;
}
async function end() {
  if (!pulling) return;
  pulling = false;
  const go = offset.value >= THRESHOLD * 0.7;
  if (!go) {
    offset.value = 0;
    return;
  }
  refreshing.value = true;
  offset.value = 52;
  try {
    if (!auth.demo) await Promise.all([tree.load(), new Promise((r) => setTimeout(r, 700))]);
    window.dispatchEvent(new CustomEvent("rodoslovnaya:refresh"));
    await (window as unknown as { __checkForUpdate?: () => Promise<void> }).__checkForUpdate?.();
  } finally {
    refreshing.value = false;
    offset.value = 0;
  }
}

onMounted(() => {
  window.addEventListener("touchstart", start, { passive: true });
  window.addEventListener("touchmove", move, { passive: true });
  window.addEventListener("touchend", end, { passive: true });
  window.addEventListener("touchcancel", end, { passive: true });
});
onBeforeUnmount(() => {
  window.removeEventListener("touchstart", start);
  window.removeEventListener("touchmove", move);
  window.removeEventListener("touchend", end);
  window.removeEventListener("touchcancel", end);
});
const ready = computed(() => offset.value >= THRESHOLD * 0.7);
</script>

<template>
  <div class="ptr" :style="{ transform: `translate(-50%, ${offset - 52}px)`, opacity: offset > 4 ? 1 : 0 }" aria-hidden="true">
    <svg class="ptr-ring" :class="{ spin: refreshing, ready }" :style="{ transform: refreshing ? undefined : `rotate(${offset * 4}deg)` }" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
      <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4.5h-4.5" />
    </svg>
  </div>
</template>

<style scoped>
.ptr { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 6px); left: 50%; z-index: 80; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: var(--surface); color: var(--text-muted); box-shadow: var(--shadow); pointer-events: none; transition: opacity 150ms; }
.ptr-ring.ready { color: var(--accent); }
.ptr-ring.spin { color: var(--accent); animation: ptrspin 800ms linear infinite; }
@keyframes ptrspin { to { transform: rotate(360deg); } }
</style>
