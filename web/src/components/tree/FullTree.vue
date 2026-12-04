<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { ancestorDepth } from "@core/events";
import Icon from "@/components/Icon.vue";
import { useTree } from "@/stores/tree";

/**
 * The whole ancestor tree on one full-screen canvas: drag to move, pinch (or +/-) to zoom, "fit" to see everything.
 * It refits when the phone is turned sideways.
 */
const props = defineProps<{ focusId: string }>();
const emit = defineEmits<{ close: []; open: [string]; centre: [string] }>();
const tree = useTree();

const BW = 76;
const BH = 50;
const GAPX = 18;
const SLOT = 56;
const gens = computed(() => Math.max(1, Math.min(6, tree.tree ? ancestorDepth(tree.tree, props.focusId) : 1)));
const W = computed(() => (gens.value + 1) * BW + gens.value * GAPX);
const H = computed(() => 2 ** gens.value * SLOT);

const grid = computed(() => {
  const rows: (string | undefined)[][] = [[props.focusId]];
  for (let g = 1; g <= gens.value; g++) {
    const next: (string | undefined)[] = [];
    for (const id of rows[g - 1]) {
      const [f, m] = id ? tree.fatherMother(id) : [undefined, undefined];
      next.push(f, m);
    }
    rows.push(next);
  }
  return rows;
});
const pos = (g: number, slot: number) => ({ x: g * (BW + GAPX), y: (slot + 0.5) * (H.value / 2 ** g) - BH / 2 });
const nodes = computed(() => {
  const out: { id: string; gen: number; x: number; y: number }[] = [];
  grid.value.forEach((row, g) => row.forEach((id, slot) => id && tree.person(id) && out.push({ id, gen: g, ...pos(g, slot) })));
  return out;
});
const lines = computed(() => {
  const d: string[] = [];
  grid.value.forEach((row, g) => {
    if (g >= gens.value) return;
    row.forEach((id, slot) => {
      if (!id) return;
      const c = pos(g, slot);
      const sx = c.x + BW;
      const sy = c.y + BH / 2;
      const mid = sx + GAPX / 2;
      for (const k of [0, 1]) {
        const pid = grid.value[g + 1][slot * 2 + k];
        if (!pid) continue;
        const p = pos(g + 1, slot * 2 + k);
        d.push(`M${sx} ${sy} H${mid} V${p.y + BH / 2} H${p.x}`);
      }
    });
  });
  return d.join(" ");
});

// --- pan and zoom ---
const stage = ref<HTMLElement | null>(null);
const tx = ref(0);
const ty = ref(0);
const s = ref(1);
const MIN = 0.12;
const MAX = 2.5;
function fit() {
  const el = stage.value;
  if (!el) return;
  const k = Math.min((el.clientWidth - 24) / W.value, (el.clientHeight - 24) / H.value);
  s.value = Math.min(1, Math.max(MIN, k));
  tx.value = (el.clientWidth - W.value * s.value) / 2;
  ty.value = (el.clientHeight - H.value * s.value) / 2;
}
/** First view: readable (fits the width), the person in the middle of the screen; scroll up and down for the rest. */
function fitWidth() {
  const el = stage.value;
  if (!el) return;
  s.value = Math.min(1, Math.max(MIN, (el.clientWidth - 24) / W.value));
  tx.value = 12;
  ty.value = el.clientHeight / 2 - (H.value * s.value) / 2;
}
function zoomAt(k: number, cx: number, cy: number) {
  const ns = Math.min(MAX, Math.max(MIN, s.value * k));
  const f = ns / s.value;
  tx.value = cx - (cx - tx.value) * f;
  ty.value = cy - (cy - ty.value) * f;
  s.value = ns;
}
function zoomCentre(k: number) {
  const el = stage.value;
  if (el) zoomAt(k, el.clientWidth / 2, el.clientHeight / 2);
}
const pointers = new Map<number, { x: number; y: number }>();
let pinch = 0;
let moved = 0;
function rel(e: PointerEvent) {
  const r = stage.value!.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
function down(e: PointerEvent) {
  pointers.set(e.pointerId, rel(e));
  if (pointers.size === 1) moved = 0;
  if (pointers.size === 2) pinch = dist();
}
function dist() {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function move(e: PointerEvent) {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  const cur = rel(e);
  if (pointers.size === 1) {
    tx.value += cur.x - prev.x;
    ty.value += cur.y - prev.y;
    moved += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
  }
  pointers.set(e.pointerId, cur);
  if (pointers.size === 2 && pinch) {
    const [a, b] = [...pointers.values()];
    const d = dist();
    zoomAt(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
    pinch = d;
    moved += 10;
  }
}
function up(e: PointerEvent) {
  pointers.delete(e.pointerId);
  pinch = 0;
}
function wheel(e: WheelEvent) {
  e.preventDefault();
  const p = { x: e.clientX - stage.value!.getBoundingClientRect().left, y: e.clientY - stage.value!.getBoundingClientRect().top };
  zoomAt(e.deltaY < 0 ? 1.12 : 0.89, p.x, p.y);
}

const selected = ref<string | null>(null);
function tap(id: string) {
  if (moved < 8) selected.value = id;
}

const onResize = () => void nextTick(fitWidth);
onMounted(() => {
  fitWidth();
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);
});
onBeforeUnmount(() => {
  window.removeEventListener("resize", onResize);
  window.removeEventListener("orientationchange", onResize);
});
const sexOf = (id: string) => tree.person(id)?.sex ?? "U";
</script>

<template>
  <div class="ft" role="dialog" aria-modal="true" aria-label="Всё древо">
    <div class="ft-top">
      <button class="ft-btn wide" @click="emit('close')"><Icon name="close" :size="20" />Закрыть</button>
      <span class="ft-spacer"></span>
      <button class="ft-btn" aria-label="Уменьшить" @click="zoomCentre(0.8)"><Icon name="minus" :size="20" /></button>
      <button class="ft-btn" aria-label="Увеличить" @click="zoomCentre(1.25)"><Icon name="plus" :size="20" /></button>
      <button class="ft-btn wide" @click="fit"><Icon name="expand" :size="20" />Всё сразу</button>
    </div>

    <div ref="stage" class="ft-stage" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @wheel="wheel">
      <div class="ft-canvas" :style="{ width: W + 'px', height: H + 'px', transform: `translate(${tx}px, ${ty}px) scale(${s})` }">
        <svg class="ft-lines" :width="W" :height="H"><path :d="lines" fill="none" /></svg>
        <button
          v-for="n in nodes"
          :key="n.id"
          class="ft-card"
          :class="[sexOf(n.id), { me: n.gen === 0, sel: selected === n.id }]"
          :style="{ left: n.x + 'px', top: n.y + 'px', width: BW + 'px', height: BH + 'px' }"
          @click="tap(n.id)"
        >
          <span class="n">{{ tree.person(n.id)!.given.split(" ")[0] }}</span>
          <span class="n">{{ tree.person(n.id)!.surname }}</span>
          <span class="y">{{ tree.person(n.id)!.birth?.date?.year ?? "" }}</span>
        </button>
      </div>
    </div>

    <div v-if="selected && tree.person(selected)" class="ft-bar">
      <div class="ft-who"><b>{{ tree.name(selected) }}</b><span>{{ tree.years(selected) }}</span></div>
      <button class="btn" @click="emit('open', selected)">Открыть</button>
      <button v-if="selected !== focusId" class="btn ghost" @click="emit('centre', selected)">Древо от него</button>
    </div>
    <div v-else class="ft-hint">Двигайте пальцем, приближайте двумя пальцами. Кнопка «Всё сразу» покажет всё древо целиком, но мелко.</div>
  </div>
</template>

<style scoped>
.ft { position: fixed; inset: 0; z-index: 95; background: var(--bg); display: flex; flex-direction: column; padding-top: env(safe-area-inset-top); }
.ft-top { display: flex; gap: 8px; align-items: center; padding: 8px 10px; flex: none; }
.ft-spacer { flex: 1; }
.ft-btn { min-width: 44px; height: 44px; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); display: inline-grid; place-items: center; font-weight: 600; font-size: 14px; }
.ft-btn.wide { display: inline-flex; gap: 6px; align-items: center; padding: 0 12px; }
.ft-stage { flex: 1 1 0; min-height: 0; overflow: hidden; touch-action: none; background: var(--surface-alt); user-select: none; position: relative; }
.ft-canvas { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.ft-lines { position: absolute; left: 0; top: 0; pointer-events: none; }
.ft-lines path { stroke: var(--text-faint); stroke-width: 2; stroke-linejoin: round; }
.ft-card { position: absolute; display: grid; align-content: center; justify-items: center; padding: 2px 3px; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); overflow: hidden; text-align: center; line-height: 1.2; }
.ft-card.M { background: var(--male-soft); border-color: transparent; }
.ft-card.F { background: var(--female-soft); border-color: transparent; }
.ft-card.me, .ft-card.sel { border: 2px solid var(--accent); }
.ft-card .n { font-size: 11px; font-weight: 600; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ft-card .y { font-size: 10px; color: var(--text-muted); }
.ft-bar { flex: none; display: flex; gap: 8px; align-items: center; padding: 10px 12px calc(10px + env(safe-area-inset-bottom)); background: var(--bg); border-top: 1px solid var(--border); }
.ft-who { flex: 1; min-width: 0; display: grid; }
.ft-who b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ft-who span { font-size: 13px; color: var(--text-muted); }
.ft-hint { flex: none; padding: 10px 14px calc(10px + env(safe-area-inset-bottom)); color: var(--text-muted); font-size: 14px; text-align: center; border-top: 1px solid var(--border); }
</style>
