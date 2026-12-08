<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import Avatar from "@/components/Avatar.vue";
import Icon from "@/components/Icon.vue";
import { useTree } from "@/stores/tree";

/**
 * The tree on a big screen: one wide chart. Ancestors open to the left, descendants to the right, the person
 * in focus in the middle with their spouses under them. Click a card to look from that person; the arrow opens the page.
 * Drag the background to move around, buttons zoom.
 */
const props = defineProps<{ focusId: string }>();
const emit = defineEmits<{ (e: "centre", id: string): void; (e: "open", id: string): void; (e: "add", personId: string, mode: "father" | "mother" | "child" | "spouse"): void }>();
const tree = useTree();

const CW = 212; // card width
const CH = 66; // card height
const GAP = 64; // space between columns
const SLOT = CH + 14; // vertical step
const HEAD = 34; // column titles

function read(key: string, def: number, min: number, max: number): number {
  try {
    const n = Number(localStorage.getItem(key));
    if (n >= min && n <= max) return n;
  } catch {
    /* ignore */
  }
  return def;
}
const up = ref(read("rodoslovnaya.dt.up", 4, 1, 6));
const down = ref(read("rodoslovnaya.dt.down", 2, 1, 4));
watch([up, down], () => {
  try {
    localStorage.setItem("rodoslovnaya.dt.up", String(up.value));
    localStorage.setItem("rodoslovnaya.dt.down", String(down.value));
  } catch {
    /* ignore */
  }
});

type Card = { key: string; id: string; col: number; slot: number; note?: string };
type Link = { from: string; to: string };

const ANC_TITLE = ["", "Родители", "Бабушки и дедушки", "Прадеды и прабабушки", "Прапрадеды", "Предки, 5-е колено", "Предки, 6-е колено"];
const DESC_TITLE = ["", "Дети", "Внуки", "Правнуки", "Праправнуки"];

const layout = computed(() => {
  const focus = props.focusId;
  let n = 0;
  const key = () => `c${n++}`;
  const spouses = tree.spouses(focus);
  const manyMarriages = spouses.length > 1;

  // ancestors (to the left): a person's slot is the middle of their parents' slots
  const aCards: Card[] = [];
  const aLinks: Link[] = [];
  let leaf = 0;
  function anc(id: string, col: number, depth: number): { key: string; slot: number } {
    const k = key();
    const [f, m] = depth < up.value ? tree.fatherMother(id) : [undefined, undefined];
    const kids = [f, m].filter((x): x is string => Boolean(x)).map((pid) => anc(pid, col - 1, depth + 1));
    const slot = kids.length ? kids.reduce((s, x) => s + x.slot, 0) / kids.length : leaf++;
    aCards.push({ key: k, id, col, slot });
    for (const kid of kids) aLinks.push({ from: k, to: kid.key });
    return { key: k, slot };
  }
  const a = anc(focus, 0, 0);
  const aLeaves = leaf;

  // descendants (to the right)
  const dCards: Card[] = [];
  const dLinks: Link[] = [];
  leaf = 0;
  function desc(id: string, col: number, depth: number, note?: string): { key: string; slot: number } {
    const k = key();
    const kids = (depth < down.value ? tree.children(id) : []).map((cid) => {
      let note2: string | undefined;
      if (depth === 0 && manyMarriages) {
        const other = tree.parents(cid).find((p) => p !== focus);
        if (other) note2 = `от брака с ${tree.person(other)?.given.split(" ")[0] ?? ""}`.trim();
      }
      return desc(cid, col + 1, depth + 1, note2);
    });
    const slot = kids.length ? kids.reduce((s, x) => s + x.slot, 0) / kids.length : leaf++;
    dCards.push({ key: k, id, col, slot, note });
    for (const kid of kids) dLinks.push({ from: k, to: kid.key });
    return { key: k, slot };
  }
  const d = desc(focus, 0, 0);
  const dLeaves = leaf;

  // put both trees on the same line through the focus person
  const mid = Math.max(a.slot, d.slot);
  const shiftA = mid - a.slot;
  const shiftD = mid - d.slot;
  // the focus card exists in both lists: keep only one
  const dOnly = dCards.filter((c) => c.col > 0);
  const dRootKey = dCards.find((c) => c.col === 0)!.key;
  const aRootKey = aCards.find((c) => c.col === 0)!.key;
  const cards: Card[] = [
    ...aCards.map((c) => ({ ...c, slot: c.slot + shiftA })),
    ...dOnly.map((c) => ({ ...c, slot: c.slot + shiftD })),
  ];
  const links: Link[] = [...aLinks, ...dLinks.map((l) => ({ from: l.from === dRootKey ? aRootKey : l.from, to: l.to }))];

  // the deepest generations that actually have people (do not draw empty columns)
  const minCol = Math.min(...cards.map((c) => c.col));
  const maxCol = Math.max(...cards.map((c) => c.col));
  const slots = Math.max(aLeaves + shiftA, dLeaves + shiftD, mid + 1 + spouses.length + 1);
  const colX = (col: number) => (col - minCol) * (CW + GAP);
  const slotY = (slot: number) => HEAD + slot * SLOT;
  const width = (maxCol - minCol + 1) * (CW + GAP) - GAP;
  const height = HEAD + Math.max(slots, mid + 2 + spouses.length) * SLOT;
  return { cards, links, minCol, maxCol, mid, spouses, colX, slotY, width, height, focusKey: aRootKey };
});

const byKey = computed(() => new Map(layout.value.cards.map((c) => [c.key, c])));
const pos = (c: Card) => ({ left: `${layout.value.colX(c.col)}px`, top: `${layout.value.slotY(c.slot)}px` });

/** Elbow lines from every person to their parents (left) or children (right). */
const paths = computed(() => {
  const L = layout.value;
  return L.links.map((l) => {
    const from = byKey.value.get(l.from)!;
    const to = byKey.value.get(l.to)!;
    const y1 = L.slotY(from.slot) + CH / 2;
    const y2 = L.slotY(to.slot) + CH / 2;
    const toLeft = to.col < from.col;
    const x1 = L.colX(from.col) + (toLeft ? 0 : CW);
    const x2 = L.colX(to.col) + (toLeft ? CW : 0);
    const xm = (x1 + x2) / 2;
    return `M${x1} ${y1} H${xm} V${y2} H${x2}`;
  });
});

const titles = computed(() => {
  const L = layout.value;
  const out: { x: number; text: string }[] = [];
  for (let col = L.minCol; col <= L.maxCol; col++) {
    const text = col < 0 ? ANC_TITLE[-col] : col === 0 ? "" : DESC_TITLE[col];
    if (text) out.push({ x: L.colX(col), text });
  }
  return out;
});

const focusCard = computed(() => layout.value.cards.find((c) => c.key === layout.value.focusKey)!);
const spouseY = (i: number) => layout.value.slotY(focusCard.value.slot + 1 + i) + 6;
const [fatherId, motherId] = [computed(() => tree.fatherMother(props.focusId)[0]), computed(() => tree.fatherMother(props.focusId)[1])];
/** Where "add" ghosts go: parents column (when missing), under the children, under the spouses. */
const childGhostSlot = computed(() => {
  const kids = layout.value.cards.filter((c) => c.col === 1).map((c) => c.slot);
  return kids.length ? Math.max(...kids) + 1 : focusCard.value.slot;
});

// zoom and move
const scale = ref(1);
const view = ref<HTMLElement | null>(null);
function fit() {
  const el = view.value;
  if (!el) return;
  const s = Math.min((el.clientWidth - 48) / layout.value.width, (el.clientHeight - 48) / layout.value.height, 1);
  scale.value = Math.max(0.35, Math.round(s * 20) / 20);
  void nextTick(centreOnFocus);
}
function zoom(delta: number) {
  scale.value = Math.min(1.4, Math.max(0.4, Math.round((scale.value + delta) * 20) / 20));
  void nextTick(centreOnFocus);
}
function centreOnFocus() {
  const el = view.value;
  if (!el) return;
  const x = (layout.value.colX(0) + CW / 2) * scale.value;
  const y = (layout.value.slotY(focusCard.value.slot) + CH / 2) * scale.value;
  el.scrollTo({ left: Math.max(0, x - el.clientWidth * 0.6), top: Math.max(0, y - el.clientHeight / 2), behavior: "auto" });
}
// normal size, centred on the person in focus (readable first); "Вместить" shows the whole chart
function reset() {
  scale.value = 1;
  void nextTick(centreOnFocus);
}
onMounted(reset);
watch(() => props.focusId, reset);
watch([up, down], reset);

let drag: { x: number; y: number; sl: number; st: number } | null = null;
function down_(e: PointerEvent) {
  if ((e.target as HTMLElement).closest("button, a")) return;
  const el = view.value!;
  drag = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop };
  el.setPointerCapture(e.pointerId);
  el.classList.add("grabbing");
}
function move_(e: PointerEvent) {
  if (!drag) return;
  view.value!.scrollLeft = drag.sl - (e.clientX - drag.x);
  view.value!.scrollTop = drag.st - (e.clientY - drag.y);
}
function up_() {
  drag = null;
  view.value?.classList.remove("grabbing");
}
function wheel(e: WheelEvent) {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  zoom(e.deltaY < 0 ? 0.05 : -0.05);
}
</script>

<template>
  <div class="dt">
    <div class="dt-bar">
      <div class="dt-group">
        <span class="dt-label">Предки</span>
        <div class="seg dt-seg" role="group" aria-label="Сколько поколений предков">
          <button v-for="n in [2, 3, 4, 5, 6]" :key="n" :class="{ on: up === n }" @click="up = n">{{ n }}</button>
        </div>
      </div>
      <div class="dt-group">
        <span class="dt-label">Потомки</span>
        <div class="seg dt-seg" role="group" aria-label="Сколько поколений потомков">
          <button v-for="n in [1, 2, 3, 4]" :key="n" :class="{ on: down === n }" @click="down = n">{{ n }}</button>
        </div>
      </div>
      <div class="dt-spacer"></div>
      <div class="dt-group">
        <button class="mini-btn" aria-label="Уменьшить" @click="zoom(-0.1)">−</button>
        <span class="dt-zoom">{{ Math.round(scale * 100) }}%</span>
        <button class="mini-btn" aria-label="Увеличить" @click="zoom(0.1)">+</button>
        <button class="mini-btn" @click="fit">Вместить</button>
      </div>
    </div>

    <div ref="view" class="dt-view" @pointerdown="down_" @pointermove="move_" @pointerup="up_" @pointercancel="up_" @wheel="wheel">
      <div class="dt-pad" :style="{ width: `${layout.width * scale + 96}px`, height: `${layout.height * scale + 96}px` }">
        <div class="dt-canvas" :style="{ width: `${layout.width}px`, height: `${layout.height}px`, transform: `scale(${scale})` }">
          <div v-for="t in titles" :key="t.x" class="dt-title" :style="{ left: `${t.x}px`, width: `${CW}px` }">{{ t.text }}</div>

          <svg class="dt-lines" :width="layout.width" :height="layout.height" aria-hidden="true">
            <path v-for="(d, i) in paths" :key="i" :d="d" />
          </svg>

          <div
            v-for="c in layout.cards"
            :key="c.key"
            class="dt-card"
            :class="[tree.person(c.id)?.sex, { focus: c.key === layout.focusKey }]"
            :style="pos(c)"
            role="button"
            tabindex="0"
            :aria-label="`${tree.name(c.id)}: показать древо от этого человека`"
            @click="c.key === layout.focusKey ? emit('open', c.id) : emit('centre', c.id)"
            @keydown.enter="c.key === layout.focusKey ? emit('open', c.id) : emit('centre', c.id)"
          >
            <Avatar v-if="tree.person(c.id)" :person="tree.person(c.id)!" small />
            <span class="dt-text">
              <span class="dt-name">{{ tree.name(c.id) }}</span>
              <span class="dt-years">{{ tree.years(c.id) || "годы неизвестны" }}<template v-if="c.note"> · {{ c.note }}</template></span>
            </span>
            <button class="dt-open" :aria-label="`Открыть страницу: ${tree.name(c.id)}`" title="Открыть страницу" @click.stop="emit('open', c.id)"><Icon name="chevron" :size="16" /></button>
          </div>

          <!-- spouses of the person in focus, under them -->
          <div
            v-for="(s, i) in layout.spouses"
            :key="s"
            class="dt-card spouse"
            :class="[tree.person(s)?.sex, { ex: tree.divorced(focusId, s) }]"
            :style="{ left: `${layout.colX(0)}px`, top: `${spouseY(i)}px` }"
            role="button"
            tabindex="0"
            :aria-label="`${tree.name(s)}: показать древо от этого человека`"
            @click="emit('centre', s)"
            @keydown.enter="emit('centre', s)"
          >
            <Avatar v-if="tree.person(s)" :person="tree.person(s)!" small />
            <span class="dt-text">
              <span class="dt-name">{{ tree.name(s) }}</span>
              <span class="dt-years">{{ tree.divorced(focusId, s) ? "в разводе" : tree.person(s)?.sex === "F" ? "жена" : tree.person(s)?.sex === "M" ? "муж" : "супруг(а)" }} · {{ tree.years(s) || "годы неизвестны" }}</span>
            </span>
            <button class="dt-open" :aria-label="`Открыть страницу: ${tree.name(s)}`" title="Открыть страницу" @click.stop="emit('open', s)"><Icon name="chevron" :size="16" /></button>
          </div>

          <!-- quick adds next to the person in focus -->
          <button v-if="!fatherId" class="dt-ghost" :style="{ left: `${layout.colX(-1)}px`, top: `${layout.slotY(focusCard.slot - 0.6)}px` }" @click="emit('add', focusId, 'father')">+ Отец</button>
          <button v-if="!motherId" class="dt-ghost" :style="{ left: `${layout.colX(-1)}px`, top: `${layout.slotY(focusCard.slot + 0.6)}px` }" @click="emit('add', focusId, 'mother')">+ Мать</button>
          <button class="dt-ghost" :style="{ left: `${layout.colX(0)}px`, top: `${spouseY(layout.spouses.length)}px` }" @click="emit('add', focusId, 'spouse')">+ Супруг(а)</button>
          <button v-if="down >= 1" class="dt-ghost" :style="{ left: `${layout.colX(1)}px`, top: `${layout.slotY(childGhostSlot)}px` }" @click="emit('add', focusId, 'child')">+ Ребёнок</button>
        </div>
      </div>
    </div>
    <p class="dt-hint">Нажмите на человека, чтобы построить древо от него. Стрелка справа открывает его страницу. Фон можно двигать мышью.</p>
  </div>
</template>

<style scoped>
.dt { display: grid; gap: 12px; }
.dt-bar { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
.dt-group { display: flex; align-items: center; gap: 8px; }
.dt-label { font-size: 13px; font-weight: 600; color: var(--text-muted); }
.dt-seg { width: auto; }
.dt-seg button { min-width: 40px; padding-inline: 12px; }
.dt-spacer { flex: 1; }
.dt-zoom { min-width: 44px; text-align: center; font-size: 13px; color: var(--text-muted); font-variant-numeric: tabular-nums; }

.dt-view { height: calc(100vh - 230px); min-height: 460px; overflow: auto; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); cursor: grab; scrollbar-width: thin; }
.dt-view.grabbing { cursor: grabbing; user-select: none; }
.dt-pad { padding: 48px; box-sizing: content-box; }
.dt-canvas { position: relative; transform-origin: 0 0; }
.dt-lines { position: absolute; inset: 0; pointer-events: none; overflow: visible; }
.dt-lines path { fill: none; stroke: var(--text-muted); stroke-opacity: 0.45; stroke-width: 1.5; stroke-linejoin: round; }
.dt-title { position: absolute; top: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--text-muted); text-align: left; }

.dt-card { position: absolute; width: 212px; height: 66px; display: flex; align-items: center; gap: 10px; padding: 8px 6px 8px 10px; border-radius: 14px; background: var(--surface); border: 1px solid var(--border); cursor: pointer; text-align: left; transition: transform 160ms var(--ease-out), box-shadow 160ms var(--ease-out); }
.dt-card.M { background: var(--male-soft); border-color: transparent; }
.dt-card.F { background: var(--female-soft); border-color: transparent; }
.dt-card.focus { border: 2px solid var(--accent); box-shadow: 0 2px 14px rgb(0 0 0 / 0.12); }
.dt-card.spouse { height: 58px; }
.dt-card.ex { opacity: 0.75; background: transparent; border: 2px dashed var(--border); }
.dt-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.dt-text { min-width: 0; flex: 1; display: grid; gap: 1px; }
.dt-name { font-weight: 600; font-size: 14px; line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.dt-years { font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dt-open { flex: none; width: 28px; height: 40px; display: grid; place-items: center; border-radius: 8px; color: var(--text-muted); opacity: 0.7; }
.dt-ghost { position: absolute; width: 212px; height: 44px; border: 2px dashed var(--border); border-radius: 12px; color: var(--accent); font-weight: 600; font-size: 14px; background: transparent; }
@media (hover: hover) {
  .dt-card:hover { transform: translateY(-1px); box-shadow: 0 4px 14px rgb(0 0 0 / 0.14); }
  .dt-open:hover { opacity: 1; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .dt-ghost:hover { border-color: var(--accent); }
}
.dt-hint { margin: 0 4px; font-size: 13px; color: var(--text-muted); }
</style>
