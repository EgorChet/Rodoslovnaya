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
/** The tree grows as you pull: branches draw in, then the nodes pop. */
const progress = computed(() => Math.min(1, offset.value / (THRESHOLD * 0.7)));
const branch = (from: number) => ({ strokeDashoffset: 1 - Math.max(0, Math.min(1, (progress.value - from) / (1 - from))) });
const node = (from: number) => ({ transform: `scale(${Math.max(0, Math.min(1, (progress.value - from) / (1 - from)))})` });
</script>

<template>
  <div class="ptr" :style="{ transform: `translate(-50%, ${offset - 60}px)`, opacity: offset > 4 ? 1 : 0 }" aria-hidden="true">
    <svg width="36" height="36" viewBox="0 0 64 64" :class="{ 'logo-anim': refreshing }" fill="none">
      <g stroke="var(--accent)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">
        <path class="b b1" pathLength="1" d="M32 43.5V40M18 40H46M18 40V36M46 40V36" :style="refreshing ? undefined : branch(0)" />
        <path class="b b2" pathLength="1" d="M18 28V24M11 24H25M11 24V20M25 24V20" :style="refreshing ? undefined : branch(0.35)" />
        <path class="b b2" pathLength="1" d="M46 28V24M39 24H53M39 24V20M53 24V20" :style="refreshing ? undefined : branch(0.35)" />
      </g>
      <g fill="var(--accent)">
        <circle class="n n0" cx="32" cy="48" r="4.5" :style="refreshing ? undefined : node(0)" />
        <circle class="n n1" cx="18" cy="32" r="4" :style="refreshing ? undefined : node(0.3)" />
        <circle class="n n1" cx="46" cy="32" r="4" :style="refreshing ? undefined : node(0.3)" />
        <circle class="n n2" cx="11" cy="16" r="4" :style="refreshing ? undefined : node(0.6)" />
        <circle class="n n2" cx="25" cy="16" r="4" :style="refreshing ? undefined : node(0.6)" />
        <circle class="n n2" cx="39" cy="16" r="4" :style="refreshing ? undefined : node(0.6)" />
        <circle class="n n2" cx="53" cy="16" r="4" :style="refreshing ? undefined : node(0.6)" />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.ptr { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 6px); left: 50%; z-index: 80; width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; background: var(--surface); box-shadow: var(--shadow); pointer-events: none; transition: opacity 150ms; }
.ptr .b { stroke-dasharray: 1; }
.ptr .n { transform-box: fill-box; transform-origin: center; }
</style>
