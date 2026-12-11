<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ancestorDepth } from "@core/events";
import Icon from "@/components/Icon.vue";
import { plural } from "@/shared/format";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/**
 * Fan chart: the person in the middle, each ring is the next generation of ancestors.
 * The father's line is the right half, the mother's the left. Tap a sector to open or re-centre.
 */
const props = defineProps<{ focusId: string }>();
const emit = defineEmits<{ pick: [string]; add: [string, "father" | "mother" | "child" | "spouse"] }>();
const tree = useTree();
const auth = useAuth();

/** A phone fits 4 generations of the fan; a big screen fits more. */
const wide = typeof window !== "undefined" && window.matchMedia("(min-width: 960px)").matches;
const CAP = wide ? 6 : 4;
/** How many generations of ancestors this person really has (at least 1), never more than the screen fits. */
const limit = computed(() => Math.max(1, Math.min(CAP, tree.tree ? ancestorDepth(tree.tree, props.focusId) : 1)));
const choices = computed(() => [limit.value - 2, limit.value - 1, limit.value].filter((n) => n >= 1));
const G = ref(limit.value);
watch(limit, (l) => (G.value = l), { immediate: true });
const zoom = ref(1);
const R = 260;
const R0 = 40;
/** Ring edges: the first ring (parents) is wider so names fit beside the centre circle. */
const bounds = computed(() => {
  const b = [R0, R0 + 66];
  const w = (R - b[1]) / (G.value - 1);
  for (let g = 2; g <= G.value; g++) b.push(b[1] + (g - 1) * w);
  return b;
});

const rows = computed(() => {
  const out: (string | undefined)[][] = [[props.focusId]];
  for (let g = 1; g <= G.value; g++) {
    const next: (string | undefined)[] = [];
    for (const id of out[g - 1]) {
      const [f, m] = id ? tree.fatherMother(id) : [undefined, undefined];
      next.push(f, m);
    }
    out.push(next);
  }
  return out;
});

const pt = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
function wedge(g: number, slot: number): string {
  const n = 2 ** g;
  const a0 = -Math.PI / 2 + (slot * 2 * Math.PI) / n + 0.004;
  const a1 = -Math.PI / 2 + ((slot + 1) * 2 * Math.PI) / n - 0.004;
  const ri = bounds.value[g - 1] + 1;
  const ro = bounds.value[g] - 1;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${pt(ro, a0)} A${ro} ${ro} 0 ${large} 1 ${pt(ro, a1)} L${pt(ri, a1)} A${ri} ${ri} 0 ${large} 0 ${pt(ri, a0)} Z`;
}

interface Sector { id?: string; g: number; slot: number; path: string; tx: number; ty: number; rot: number; lines: string[]; font: number; canAdd?: { parent: string; role: "father" | "mother" } }
const sectors = computed<Sector[]>(() => {
  const out: Sector[] = [];
  for (let g = 1; g <= G.value; g++) {
    const n = 2 ** g;
    rows.value[g].forEach((id, slot) => {
      const am = -Math.PI / 2 + ((slot + 0.5) * 2 * Math.PI) / n;
      const rm = (bounds.value[g - 1] + bounds.value[g]) / 2;
      const p = id ? tree.person(id) : undefined;
      const tx = rm * Math.cos(am);
      const ty = rm * Math.sin(am);
      const deg = (am * 180) / Math.PI;
      // text direction: ring 1-2 horizontal, middle rings along the arc, outer rings along the radius
      let rot = 0;
      let lines: string[] = [];
      let font = 12;
      if (p) {
        const first = p.given.split(" ")[0];
        const year = p.birth?.date?.year ? String(p.birth.date.year) : "";
        if (g <= 2) {
          rot = 0;
          lines = [first, p.surname, year];
          font = g === 1 ? 11.5 : 10.5;
        } else if (g <= 4) {
          rot = deg + 90;
          if (rot > 90 && rot < 270) rot += 180;
          lines = [first, p.surname];
          font = (g === 3 ? 10 : 8.5) * (G.value <= 4 ? 1.15 : 1);
        } else {
          rot = deg;
          if (rot > 90 && rot < 270) rot += 180;
          lines = [`${first.charAt(0)}.${p.surname.charAt(0)}.`];
          font = g === 5 ? 9 : 7.5;
        }
      }
      const parent = g > 1 ? rows.value[g - 1][Math.floor(slot / 2)] : props.focusId;
      out.push({ id, g, slot, path: wedge(g, slot), tx, ty, rot, lines, font, canAdd: !id && parent && !auth.demo && g <= 3 ? { parent, role: slot % 2 === 0 ? "father" : "mother" } : undefined });
    });
  }
  return out;
});
const zoomBy = (k: number) => (zoom.value = Math.min(3, Math.max(1, zoom.value * k)));
const me = computed(() => tree.person(props.focusId));
</script>

<template>
  <div>
    <div class="fan-bar">
      <span v-if="choices.length > 1" class="fan-cap">Поколений:</span>
      <span v-else class="fan-cap" style="flex: 1">Предков: {{ G }} {{ plural(G, "поколение", "поколения", "поколений") }}</span>
      <div v-if="choices.length > 1" class="seg" style="flex: 1; min-width: 0">
        <button v-for="n in choices" :key="n" :class="{ on: G === n }" @click="G = n">{{ n }}</button>
      </div>
      <button class="fan-zoom" aria-label="Уменьшить" @click="zoomBy(0.8)"><Icon name="minus" :size="20" /></button>
      <button class="fan-zoom" aria-label="Увеличить" @click="zoomBy(1.25)"><Icon name="plus" :size="20" /></button>
    </div>
    <p class="faint" style="margin: 0 4px 8px">Веер предков: справа линия отца, слева линия матери. Нажмите на сектор. Дальние поколения можно приблизить кнопкой «+».</p>
    <div class="fan-scroll">
      <svg class="fan" :style="{ width: zoom * 100 + '%' }" viewBox="-262 -262 524 524" role="img" aria-label="Веер предков">
        <g v-for="s in sectors" :key="s.g + '-' + s.slot">
          <path
            :d="s.path"
            class="sec"
            :class="[s.id ? tree.person(s.id)?.sex : 'empty', { add: s.canAdd }]"
            @click="s.id ? emit('pick', s.id) : s.canAdd && emit('add', s.canAdd.parent, s.canAdd.role)"
          />
          <text v-if="s.lines.length" :transform="`translate(${s.tx.toFixed(1)} ${s.ty.toFixed(1)}) rotate(${s.rot.toFixed(1)})`" class="lbl" :font-size="s.font" text-anchor="middle" pointer-events="none">
            <tspan v-for="(l, i) in s.lines" :key="i" x="0" :dy="i === 0 ? -(s.lines.length - 1) * 0.55 + 'em' : '1.1em'">{{ l }}</tspan>
          </text>
          <text v-else-if="s.canAdd" :transform="`translate(${s.tx.toFixed(1)} ${s.ty.toFixed(1)})`" class="plus" text-anchor="middle" dominant-baseline="central" pointer-events="none">+</text>
        </g>
        <g class="centre" @click="emit('pick', focusId)">
          <circle r="40" :class="me?.sex" />
          <text class="lbl" text-anchor="middle" font-size="11"><tspan x="0" dy="-0.4em">{{ me?.given.split(" ")[0] }}</tspan><tspan x="0" dy="1.2em">{{ me?.surname }}</tspan></text>
        </g>
      </svg>
    </div>
  </div>
</template>

<style scoped>
.fan-bar { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
.fan-cap { font-size: 14px; color: var(--text-muted); font-weight: 600; flex: none; }
.fan-zoom { width: 44px; height: 44px; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); display: grid; place-items: center; flex: none; }
.fan-scroll { overflow: auto; max-height: calc(76dvh / var(--ui-zoom, 1)); border: 1px solid var(--border); border-radius: 16px; background: var(--surface-alt); -webkit-overflow-scrolling: touch; }
.fan { display: block; margin: 0 auto; max-width: none; min-width: 100%; }
.sec { stroke: none; cursor: pointer; transition: opacity 120ms; }
.sec:active { opacity: 0.7; }
.sec.M { fill: var(--male-soft); }
.sec.F { fill: var(--female-soft); }
.sec.U { fill: var(--surface); }
.sec.empty { fill: transparent; stroke: var(--border); stroke-dasharray: 3 3; stroke-width: 1; cursor: default; }
.sec.empty.add { cursor: pointer; stroke: var(--accent); }
.lbl { fill: var(--text); font-weight: 600; font-family: system-ui, sans-serif; }
.plus { fill: var(--accent); font-size: 18px; font-weight: 700; }
.centre circle { fill: var(--surface); stroke: var(--accent); stroke-width: 3; cursor: pointer; }
.centre circle.M { fill: var(--male-soft); }
.centre circle.F { fill: var(--female-soft); }
</style>
