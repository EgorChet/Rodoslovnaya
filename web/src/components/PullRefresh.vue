<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { pullActive, pullHeld, pullOffset } from "@/shared/pull";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/**
 * Pull the page down from the very top to refresh it (an installed iPhone app has no browser pull-to-refresh).
 * Reloads the tree, tells open screens to reload their lists, and checks whether a new version is out.
 */
const tree = useTree();
const auth = useAuth();
const offset = pullOffset;
const refreshing = ref(false);
const note = ref("");
const THRESHOLD = 64;
let startY = 0;
let pulling = false;

const modalOpen = () => Boolean(document.querySelector(".sheet-back, .viewer, .av-lb, .lightbox"));

function start(e: TouchEvent) {
  if (refreshing.value || e.touches.length !== 1 || window.scrollY > 0 || modalOpen()) return;
  startY = e.touches[0].clientY;
  pulling = true;
  pullHeld.value = true;
}
function move(e: TouchEvent) {
  if (!pulling) return;
  if (window.scrollY > 0) {
    pulling = false;
    offset.value = 0;
    return;
  }
  const dy = e.touches[0].clientY - startY;
  // rubber band: the further you pull, the harder it gets
  offset.value = dy > 0 ? 120 * (1 - Math.exp(-dy / 190)) : 0;
  if (dy > 0) pullActive.value = true;
}
async function end() {
  if (!pulling) return;
  pulling = false;
  pullHeld.value = false;
  const go = offset.value >= THRESHOLD;
  if (!go) {
    offset.value = 0;
    setTimeout(() => (pullActive.value = false), 360);
    return;
  }
  refreshing.value = true;
  offset.value = 60;
  try {
    if (!auth.demo) await Promise.all([tree.load(), new Promise((r) => setTimeout(r, 700))]);
    if (tree.error) {
      note.value = "Нет связи. Показаны сохранённые данные.";
      setTimeout(() => (note.value = ""), 3200);
    } else {
      note.value = "Обновлено";
      setTimeout(() => (note.value = ""), 1400);
    }
    window.dispatchEvent(new CustomEvent("rodoslovnaya:refresh"));
    await (window as unknown as { __checkForUpdate?: (manual?: boolean) => Promise<void> }).__checkForUpdate?.(true);
  } finally {
    refreshing.value = false;
    offset.value = 0;
    setTimeout(() => (pullActive.value = false), 360);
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
const progress = computed(() => Math.min(1, offset.value / THRESHOLD));
const branch = (from: number) => ({ strokeDashoffset: 1 - Math.max(0, Math.min(1, (progress.value - from) / (1 - from))) });
const node = (from: number) => ({ transform: `scale(${Math.max(0, Math.min(1, (progress.value - from) / (1 - from)))})` });
</script>

<template>
  <div v-if="note" class="ptr-note" role="status">{{ note }}</div>
  <div class="ptr" :class="{ held: pullHeld }" :style="{ transform: `translate(-50%, ${offset / 2 - 28}px) scale(${0.55 + 0.45 * progress})`, opacity: offset > 6 ? 1 : 0 }" aria-hidden="true">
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
.ptr { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 8px); left: 50%; z-index: 80; width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; background: var(--surface); box-shadow: var(--shadow); pointer-events: none; transition: opacity 150ms, transform 320ms cubic-bezier(0.23, 1, 0.32, 1); }
.ptr.held { transition: opacity 150ms; }
.ptr-note { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 10px); left: 50%; transform: translateX(-50%); z-index: 85; background: var(--text); color: var(--bg); padding: 9px 16px; border-radius: 999px; font-size: 14px; font-weight: 600; box-shadow: var(--shadow); white-space: nowrap; }
.ptr .b { stroke-dasharray: 1; }
.ptr .n { transform-box: fill-box; transform-origin: center; }
</style>
