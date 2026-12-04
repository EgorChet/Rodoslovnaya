<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import Icon from "@/components/Icon.vue";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/**
 * Classic ancestor chart: the person at the bottom, parents above, lines between generations.
 * It is wider than a phone, so it scrolls sideways; the plus and minus buttons zoom it.
 */
const props = defineProps<{ focusId: string }>();
const emit = defineEmits<{ pick: [string]; add: [string, "father" | "mother" | "child" | "spouse"] }>();
const tree = useTree();
const auth = useAuth();

const gens = ref(4); // generations above the person
const zoom = ref(0.85);
const CW = 100; // width of one slot
const BW = 90; // card width
const BH = 56; // card height
const GAP = 44; // vertical gap between generations

const W = computed(() => 2 ** gens.value * CW);
const H = computed(() => (gens.value + 1) * (BH + GAP) - GAP);

interface Node { id: string; gen: number; slot: number; x: number; y: number }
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
const pos = (g: number, slot: number) => ({ x: (slot + 0.5) * (W.value / 2 ** g) - BW / 2, y: (gens.value - g) * (BH + GAP) });

const nodes = computed<Node[]>(() => {
  const out: Node[] = [];
  grid.value.forEach((row, g) => row.forEach((id, slot) => id && tree.person(id) && out.push({ id, gen: g, slot, ...pos(g, slot) })));
  return out;
});
/** "+" placeholders for missing parents of people shown, only near the top of the chart to keep it calm. */
const holes = computed(() => {
  if (auth.demo) return [];
  const out: { parent: string; role: "father" | "mother"; x: number; y: number }[] = [];
  grid.value.forEach((row, g) => {
    if (g >= gens.value || g > 2) return;
    row.forEach((id, slot) => {
      if (!id) return;
      for (const k of [0, 1]) if (!grid.value[g + 1][slot * 2 + k]) out.push({ parent: id, role: k === 0 ? "father" : "mother", ...pos(g + 1, slot * 2 + k) });
    });
  });
  return out;
});
const lines = computed(() => {
  const d: string[] = [];
  grid.value.forEach((row, g) => {
    if (g >= gens.value) return;
    row.forEach((id, slot) => {
      if (!id) return;
      const c = pos(g, slot);
      const cx = c.x + BW / 2;
      const mid = c.y - GAP / 2;
      for (const k of [0, 1]) {
        const pid = grid.value[g + 1][slot * 2 + k];
        if (!pid) continue;
        const p = pos(g + 1, slot * 2 + k);
        d.push(`M${cx} ${c.y} V${mid} H${p.x + BW / 2} V${p.y + BH}`);
      }
    });
  });
  return d.join(" ");
});

const scroller = ref<HTMLElement | null>(null);
function centreScroll() {
  const el = scroller.value;
  if (el) el.scrollLeft = Math.max(0, (W.value * zoom.value - el.clientWidth) / 2);
}
onMounted(() => void nextTick(centreScroll));
watch([() => props.focusId, gens], () => void nextTick(centreScroll));
const zoomBy = (k: number) => (zoom.value = Math.min(1.6, Math.max(0.35, zoom.value * k)));
const sexOf = (id: string) => tree.person(id)?.sex ?? "U";
</script>

<template>
  <div>
    <div class="ch-bar">
      <div class="seg" style="flex: 1">
        <button v-for="n in [3, 4, 5]" :key="n" :class="{ on: gens === n }" @click="gens = n">{{ n }} поколения</button>
      </div>
      <button class="ch-zoom" aria-label="Уменьшить" @click="zoomBy(0.8)"><Icon name="minus" :size="20" /></button>
      <button class="ch-zoom" aria-label="Увеличить" @click="zoomBy(1.25)"><Icon name="plus" :size="20" /></button>
    </div>
    <p class="faint" style="margin: 0 4px 8px">Двигайте схему пальцем. Нажмите на человека, чтобы открыть его или построить схему от него.</p>

    <div ref="scroller" class="ch-scroll">
      <div :style="{ width: W * zoom + 'px', height: H * zoom + 'px' }">
        <div class="ch-canvas" :style="{ width: W + 'px', height: H + 'px', transform: `scale(${zoom})` }">
          <svg class="ch-lines" :width="W" :height="H"><path :d="lines" fill="none" /></svg>
          <button
            v-for="n in nodes"
            :key="n.id"
            class="ch-card"
            :class="[sexOf(n.id), { me: n.gen === 0 }]"
            :style="{ left: n.x + 'px', top: n.y + 'px', width: BW + 'px', height: BH + 'px' }"
            @click="emit('pick', n.id)"
          >
            <span class="n">{{ tree.person(n.id)!.given.split(" ")[0] }}</span>
            <span class="n">{{ tree.person(n.id)!.surname }}</span>
            <span class="y">{{ tree.person(n.id)!.birth?.date?.year ?? "" }}</span>
          </button>
          <button
            v-for="h in holes"
            :key="h.parent + h.role"
            class="ch-card hole"
            :style="{ left: h.x + 'px', top: h.y + 'px', width: BW + 'px', height: BH + 'px' }"
            :aria-label="h.role === 'father' ? 'Добавить отца' : 'Добавить мать'"
            @click="emit('add', h.parent, h.role)"
          >
            + {{ h.role === "father" ? "отец" : "мать" }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ch-bar { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
.ch-zoom { width: 44px; height: 44px; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); display: grid; place-items: center; flex: none; }
.ch-scroll { overflow: auto; max-height: 70dvh; border: 1px solid var(--border); border-radius: 16px; background: var(--surface-alt); -webkit-overflow-scrolling: touch; }
.ch-canvas { position: relative; transform-origin: 0 0; padding: 0; }
.ch-lines { position: absolute; left: 0; top: 0; pointer-events: none; }
.ch-lines path { stroke: var(--text-faint); stroke-width: 2; stroke-linejoin: round; }
.ch-card { position: absolute; display: grid; align-content: center; justify-items: center; padding: 3px 4px; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); overflow: hidden; text-align: center; line-height: 1.2; }
.ch-card.M { background: var(--male-soft); border-color: transparent; }
.ch-card.F { background: var(--female-soft); border-color: transparent; }
.ch-card.me { border: 2px solid var(--accent); }
.ch-card .n { font-size: 12px; font-weight: 600; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ch-card .y { font-size: 11px; color: var(--text-muted); }
.ch-card.hole { background: transparent; border: 2px dashed var(--accent); color: var(--accent); font-weight: 600; font-size: 12px; }
</style>
