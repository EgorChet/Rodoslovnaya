<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Avatar from "@/components/Avatar.vue";
import Icon from "@/components/Icon.vue";
import { useTree } from "@/stores/tree";

/**
 * The tree on a big screen, as one chart. Top to bottom (the default): ancestors above, the person in focus in the
 * middle with spouses beside, descendants below. Left to right is the alternative. Click a card to look from that person;
 * the panel on the right lists the person's close family for one-click moves and quick adds.
 */
const props = defineProps<{ focusId: string }>();
const emit = defineEmits<{ (e: "centre", id: string): void; (e: "open", id: string): void; (e: "add", personId: string, mode: "father" | "mother" | "child" | "spouse"): void }>();
const tree = useTree();

const CW = 212; // card width
const CH = 66; // card height
const SIDE_GAP = 16; // between cards in one row
const ROW_GAP = 58; // between rows (top to bottom)
const COL_GAP = 64; // between columns (left to right)
const PAD = 56;

function readNum(key: string, def: number, min: number, max: number): number {
  try {
    const n = Number(localStorage.getItem(key));
    if (n >= min && n <= max) return n;
  } catch {
    /* ignore */
  }
  return def;
}
function readStr(key: string, def: string, ok: string[]): string {
  try {
    const v = localStorage.getItem(key);
    if (v && ok.includes(v)) return v;
  } catch {
    /* ignore */
  }
  return def;
}
const up = ref(readNum("rodoslovnaya.dt.up", 3, 1, 6));
const down = ref(readNum("rodoslovnaya.dt.down", 2, 1, 6));
const vertical = ref(readStr("rodoslovnaya.dt.dir", "v", ["v", "h"]) === "v");
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}
// only the buttons are remembered; jumping to "Начало рода" sets a wider view for that visit only
function pickUp(n: number) {
  up.value = n;
  save("rodoslovnaya.dt.up", String(n));
}
function pickDown(n: number) {
  down.value = n;
  save("rodoslovnaya.dt.down", String(n));
}
watch(vertical, (v) => save("rodoslovnaya.dt.dir", v ? "v" : "h"));

type Card = { key: string; id: string; col: number; slot: number; note?: string };
type Link = { from: string; to: string };

const ANC_TITLE = ["", "Родители", "Бабушки и дедушки", "Прадеды и прабабушки", "Прапрадеды", "Предки, 5-е колено", "Предки, 6-е колено"];
const DESC_TITLE = ["", "Дети", "Внуки", "Правнуки", "Праправнуки", "5-е колено потомков", "6-е колено потомков"];

/** Who is where: "col" is the generation (negative = ancestors), "slot" the place across the row. */
const model = computed(() => {
  const focus = props.focusId;
  let n = 0;
  const key = () => `c${n++}`;
  const spouses = tree.spouses(focus);
  const manyMarriages = spouses.length > 1;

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

  // both halves share the line through the person in focus
  const mid = Math.max(a.slot, d.slot);
  const shiftA = mid - a.slot;
  const shiftD = mid - d.slot;
  const dRootKey = dCards.find((c) => c.col === 0)!.key;
  const aRootKey = aCards.find((c) => c.col === 0)!.key;
  const cards: Card[] = [
    ...aCards.map((c) => ({ ...c, slot: c.slot + shiftA })),
    ...dCards.filter((c) => c.col > 0).map((c) => ({ ...c, slot: c.slot + shiftD })),
  ];
  const links: Link[] = [...aLinks, ...dLinks.map((l) => ({ from: l.from === dRootKey ? aRootKey : l.from, to: l.to }))];
  const minCol = Math.min(...cards.map((c) => c.col));
  const maxCol = Math.max(...cards.map((c) => c.col));
  const lastSlot = Math.max(aLeaves - 1 + shiftA, dLeaves - 1 + shiftD, mid + spouses.length, ...cards.map((c) => c.slot));
  return { cards, links, minCol, maxCol, mid, spouses, lastSlot, focusKey: aRootKey };
});

// geometry for the chosen direction
const geo = computed(() => {
  const m = model.value;
  const rows = m.maxCol - m.minCol + 1;
  if (vertical.value) {
    const step = CW + SIDE_GAP;
    return {
      width: (m.lastSlot + 1) * step - SIDE_GAP,
      height: rows * (CH + ROW_GAP) - ROW_GAP + 26,
      x: (c: { slot: number }) => c.slot * step,
      y: (c: { col: number }) => 26 + (c.col - m.minCol) * (CH + ROW_GAP),
    };
  }
  const step = CH + 14;
  return {
    width: rows * (CW + COL_GAP) - COL_GAP,
    height: 26 + (m.lastSlot + 1) * step,
    x: (c: { col: number }) => (c.col - m.minCol) * (CW + COL_GAP),
    y: (c: { slot: number }) => 26 + c.slot * step,
  };
});
const at = (c: { col: number; slot: number }) => ({ left: `${geo.value.x(c as never)}px`, top: `${geo.value.y(c as never)}px` });

const byKey = computed(() => new Map(model.value.cards.map((c) => [c.key, c])));
const focusCard = computed(() => model.value.cards.find((c) => c.key === model.value.focusKey)!);
/** The spouses of the person in focus sit next to them in the same row (below them in a left-to-right chart). */
const spouseAt = (i: number) => at({ col: 0, slot: focusCard.value.slot + 1 + i });

const hover = ref<string | null>(null);
const hotLinks = computed(() => {
  const hot = new Set<Link>();
  let k = hover.value;
  while (k) {
    const l = model.value.links.find((x) => x.to === k);
    if (!l) break;
    hot.add(l);
    k = l.from;
  }
  return hot;
});
const paths = computed(() =>
  model.value.links.map((l) => {
    const from = byKey.value.get(l.from)!;
    const to = byKey.value.get(l.to)!;
    const fx = geo.value.x(from as never);
    const fy = geo.value.y(from as never);
    const tx = geo.value.x(to as never);
    const ty = geo.value.y(to as never);
    const toAncestor = to.col < from.col;
    let d: string;
    if (vertical.value) {
      const x1 = fx + CW / 2;
      const x2 = tx + CW / 2;
      const y1 = toAncestor ? fy : fy + CH;
      const y2 = toAncestor ? ty + CH : ty;
      const ym = (y1 + y2) / 2;
      d = `M${x1} ${y1} V${ym} H${x2} V${y2}`;
    } else {
      const y1 = fy + CH / 2;
      const y2 = ty + CH / 2;
      const x1 = toAncestor ? fx : fx + CW;
      const x2 = toAncestor ? tx + CW : tx;
      const xm = (x1 + x2) / 2;
      d = `M${x1} ${y1} H${xm} V${y2} H${x2}`;
    }
    return { d, hot: hotLinks.value.has(l) };
  }),
);

const titles = computed(() => {
  const m = model.value;
  const out: { style: Record<string, string>; text: string }[] = [];
  for (let col = m.minCol; col <= m.maxCol; col++) {
    const text = col < 0 ? ANC_TITLE[-col] : col === 0 ? "" : DESC_TITLE[col];
    if (!text) continue;
    const p: Record<string, string> = vertical.value ? { left: "0px", top: `${geo.value.y({ col } as never) - 22}px` } : { left: `${geo.value.x({ col } as never)}px`, top: "0px", width: `${CW}px` };
    out.push({ text, style: p });
  }
  return out;
});

// the close family of the person in focus (side panel)
const focus = computed(() => tree.person(props.focusId));
const lists = computed(() => {
  const id = props.focusId;
  const [f, m] = tree.fatherMother(id);
  return {
    parents: [f, m].filter((x): x is string => Boolean(x)),
    siblings: tree.siblings(id),
    spouses: tree.spouses(id),
    children: tree.children(id),
    fatherMissing: !f,
    motherMissing: !m,
  };
});

// where the family begins: people without known parents who have many descendants, one click away
const roots = computed(() => {
  const all = tree.tree?.persons ?? {};
  const memo = new Map<string, { count: number; depth: number }>();
  function walk(id: string, seen: Set<string>): { count: number; depth: number } {
    const hit = memo.get(id);
    if (hit) return hit;
    if (seen.has(id)) return { count: 0, depth: 0 };
    seen.add(id);
    let count = 0;
    let depth = 0;
    for (const c of tree.children(id)) {
      const r = walk(c, seen);
      count += 1 + r.count;
      depth = Math.max(depth, 1 + r.depth);
    }
    const out = { count, depth };
    memo.set(id, out);
    return out;
  }
  return Object.keys(all)
    .filter((id) => tree.parents(id).length === 0)
    .map((id) => ({ id, ...walk(id, new Set()) }))
    .filter((r) => r.count >= 6)
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
});
const rootsOpen = ref(false);
/** Back to me, with my own saved number of generations. */
function home() {
  up.value = readNum("rodoslovnaya.dt.up", 3, 1, 6);
  down.value = readNum("rodoslovnaya.dt.down", 2, 1, 6);
  emit("centre", tree.rootId!);
}
function goRoot(r: { id: string; depth: number }) {
  rootsOpen.value = false;
  down.value = Math.min(6, Math.max(1, r.depth));
  up.value = 1;
  emit("centre", r.id);
}

// zoom and move
const scale = ref(1);
const view = ref<HTMLElement | null>(null);
const full = ref(false);
/** The close-family panel floats over the chart (closed by default) so the chart keeps the whole width. */
const panel = ref(false);
function toggleFull() {
  full.value = !full.value;
  void nextTick(centreOnFocus);
}
function onKey(e: KeyboardEvent) {
  if (e.key === "Escape" && full.value) toggleFull();
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));

const query = ref("");
const hits = computed(() => (query.value.trim() ? tree.search(query.value, 8) : []));
function jump(id: string) {
  query.value = "";
  emit("centre", id);
}

/** Cards keep one size. Only the "show everything at once" button shrinks the chart (and the same button restores it). */
const overview = ref(false);
function applyScale() {
  const el = view.value;
  if (overview.value && el) {
    const s = Math.min((el.clientWidth - PAD * 2) / geo.value.width, (el.clientHeight - PAD * 2) / geo.value.height, 1);
    scale.value = Math.max(0.3, Math.floor(s * 20) / 20);
  } else {
    scale.value = 1;
  }
}
function centreOnFocus() {
  const el = view.value;
  if (!el) return;
  const c = focusCard.value;
  const x = (geo.value.x(c as never) + CW / 2) * scale.value + PAD;
  const y = (geo.value.y(c as never) + CH / 2) * scale.value + PAD;
  const totalW = geo.value.width * scale.value + PAD * 2;
  const totalH = geo.value.height * scale.value + PAD * 2;
  // when everything fits on an axis there is nothing to scroll there
  const left = totalW <= el.clientWidth ? 0 : Math.max(0, x - el.clientWidth / 2);
  const top = totalH <= el.clientHeight ? 0 : Math.max(0, y - el.clientHeight * (vertical.value ? 0.45 : 0.5));
  el.scrollTo({ left, top, behavior: "smooth" });
}
function reset() {
  applyScale();
  void nextTick(centreOnFocus);
}
onMounted(reset);
watch(() => props.focusId, reset);
watch([up, down, vertical, overview], reset);

let drag: { x: number; y: number; sl: number; st: number } | null = null;
function pointerDown(e: PointerEvent) {
  if ((e.target as HTMLElement).closest("button, a, [role=button]")) return;
  const el = view.value!;
  drag = { x: e.clientX, y: e.clientY, sl: el.scrollLeft, st: el.scrollTop };
  el.setPointerCapture(e.pointerId);
  el.classList.add("grabbing");
}
function pointerMove(e: PointerEvent) {
  if (!drag) return;
  view.value!.scrollLeft = drag.sl - (e.clientX - drag.x);
  view.value!.scrollTop = drag.st - (e.clientY - drag.y);
}
function pointerUp() {
  drag = null;
  view.value?.classList.remove("grabbing");
}
const years = (id: string) => tree.years(id) || "годы неизвестны";
</script>

<template>
  <div class="dt" :class="{ full }">
    <div class="dt-bar">
      <div class="dt-search">
        <Icon name="search" :size="18" />
        <input v-model="query" type="search" placeholder="Найти человека…" aria-label="Найти человека в древе" />
        <ul v-if="hits.length" class="dt-hits">
          <li v-for="h in hits" :key="h.id"><button @click="jump(h.id)">{{ tree.name(h.id) }} <span class="faint">{{ tree.years(h.id) }}</span></button></li>
        </ul>
      </div>
      <button v-if="focusId !== tree.rootId" class="mini-btn" @click="home"><Icon name="user" :size="16" /> Ко мне</button>
      <div v-if="roots.length" class="dt-roots">
        <button class="mini-btn" :aria-expanded="rootsOpen" @click="rootsOpen = !rootsOpen"><Icon name="tree" :size="16" /> Начало рода</button>
        <ul v-if="rootsOpen" class="dt-hits dt-roots-list">
          <li v-for="r in roots" :key="r.id"><button @click="goRoot(r)">{{ tree.name(r.id) }} <span class="faint">{{ tree.years(r.id) }} · потомков: {{ r.count }}</span></button></li>
        </ul>
      </div>
      <div class="dt-group">
        <span class="dt-label">Предки</span>
        <div class="dt-step" role="group" aria-label="Сколько поколений предков">
          <button aria-label="Меньше поколений предков" :disabled="up <= 1" @click="pickUp(up - 1)">−</button>
          <span aria-live="polite">{{ up }}</span>
          <button aria-label="Больше поколений предков" :disabled="up >= 6" @click="pickUp(up + 1)">+</button>
        </div>
      </div>
      <div class="dt-group">
        <span class="dt-label">Потомки</span>
        <div class="dt-step" role="group" aria-label="Сколько поколений потомков">
          <button aria-label="Меньше поколений потомков" :disabled="down <= 1" @click="pickDown(down - 1)">−</button>
          <span aria-live="polite">{{ down }}</span>
          <button aria-label="Больше поколений потомков" :disabled="down >= 6" @click="pickDown(down + 1)">+</button>
        </div>
      </div>
      <div class="seg dt-seg" role="group" aria-label="Направление схемы">
        <button :class="{ on: vertical }" @click="vertical = true">Сверху вниз</button>
        <button :class="{ on: !vertical }" @click="vertical = false">Слева направо</button>
      </div>
      <div class="dt-spacer"></div>
      <div class="dt-group">
        <button class="mini-btn" :class="{ on: overview }" :aria-pressed="overview" title="Уменьшить схему, чтобы увидеть всё сразу" @click="overview = !overview">{{ overview ? "Обычный размер" : "Показать всё сразу" }}</button>
        <button class="mini-btn" :class="{ on: panel }" :aria-pressed="panel" @click="panel = !panel">Семья</button>
        <button class="mini-btn" :aria-label="full ? 'Выйти из полного экрана' : 'Древо на весь экран'" @click="toggleFull">{{ full ? "Закрыть (Esc)" : "На весь экран" }}</button>
      </div>
    </div>

    <div class="dt-main">
      <div ref="view" class="dt-view" @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pointerUp" @pointercancel="pointerUp">
        <div class="dt-pad" :style="{ width: `${geo.width * scale}px`, height: `${geo.height * scale}px` }">
          <div class="dt-canvas" :style="{ width: `${geo.width}px`, height: `${geo.height}px`, transform: `scale(${scale})` }">
            <div v-for="t in titles" :key="t.text" class="dt-title" :style="t.style">{{ t.text }}</div>

            <svg class="dt-lines" :width="geo.width" :height="geo.height" aria-hidden="true">
              <path v-for="(p, i) in paths" :key="i" :d="p.d" :class="{ hot: p.hot }" />
            </svg>

            <div
              v-for="c in model.cards"
              :key="c.key"
              class="dt-card"
              :class="[tree.person(c.id)?.sex, { focus: c.key === model.focusKey }]"
              :style="at(c)"
              role="button"
              tabindex="0"
              :aria-label="`${tree.name(c.id)}: показать древо от этого человека`"
              @mouseenter="hover = c.key"
              @mouseleave="hover = null"
              @click="c.key === model.focusKey ? emit('open', c.id) : emit('centre', c.id)"
              @keydown.enter="c.key === model.focusKey ? emit('open', c.id) : emit('centre', c.id)"
            >
              <Avatar v-if="tree.person(c.id)" :person="tree.person(c.id)!" small />
              <span class="dt-text">
                <span class="dt-name">{{ tree.name(c.id) }}<span v-if="c.id === tree.rootId" class="dt-me">вы</span></span>
                <span class="dt-years">{{ years(c.id) }}<template v-if="c.note"> · {{ c.note }}</template></span>
              </span>
              <button class="dt-open" :aria-label="`Открыть страницу: ${tree.name(c.id)}`" title="Открыть страницу" @click.stop="emit('open', c.id)"><Icon name="chevron" :size="16" /></button>
            </div>

            <div
              v-for="(s, i) in model.spouses"
              :key="s"
              class="dt-card spouse"
              :class="[tree.person(s)?.sex, { ex: tree.divorced(focusId, s) }]"
              :style="spouseAt(i)"
              role="button"
              tabindex="0"
              :aria-label="`${tree.name(s)}: показать древо от этого человека`"
              @click="emit('centre', s)"
              @keydown.enter="emit('centre', s)"
            >
              <Avatar v-if="tree.person(s)" :person="tree.person(s)!" small />
              <span class="dt-text">
                <span class="dt-name">{{ tree.name(s) }}</span>
                <span class="dt-years">{{ tree.divorced(focusId, s) ? "в разводе" : tree.person(s)?.sex === "F" ? "жена" : tree.person(s)?.sex === "M" ? "муж" : "супруг(а)" }} · {{ years(s) }}</span>
              </span>
              <button class="dt-open" :aria-label="`Открыть страницу: ${tree.name(s)}`" title="Открыть страницу" @click.stop="emit('open', s)"><Icon name="chevron" :size="16" /></button>
            </div>
          </div>
        </div>
      </div>

      <!-- the person in focus and their close family -->
      <aside v-if="focus && panel" class="dt-side" aria-label="Выбранный человек">
        <button class="dt-side-close" aria-label="Закрыть панель" @click="panel = false"><Icon name="close" :size="18" /></button>
        <div class="dt-who">
          <Avatar :person="focus" big />
          <div class="dt-who-text">
            <div class="dt-who-name">{{ tree.name(focusId) }}</div>
            <div class="faint">{{ tree.years(focusId) }}<template v-if="tree.relation(focusId)"> · {{ tree.relation(focusId) }}</template></div>
          </div>
        </div>
        <button class="btn block" @click="emit('open', focusId)">Открыть страницу</button>
        <button v-if="focusId !== tree.rootId" class="btn ghost block" @click="emit('centre', tree.rootId!)"><Icon name="user" :size="18" />Ко мне</button>

        <template v-for="g in [
          { title: 'Родители', ids: lists.parents, add: [lists.fatherMissing ? 'father' : null, lists.motherMissing ? 'mother' : null] },
          { title: 'Братья и сёстры', ids: lists.siblings, add: [] },
          { title: 'Супруги', ids: lists.spouses, add: ['spouse'] },
          { title: 'Дети', ids: lists.children, add: ['child'] },
        ]" :key="g.title">
          <div class="dt-side-title">
            <span>{{ g.title }}</span>
            <span class="dt-side-add">
              <button v-for="m in g.add.filter(Boolean)" :key="String(m)" class="mini-btn" @click="emit('add', focusId, m as 'father' | 'mother' | 'child' | 'spouse')">+ {{ m === "father" ? "Отец" : m === "mother" ? "Мать" : m === "spouse" ? "Супруг(а)" : "Ребёнок" }}</button>
            </span>
          </div>
          <p v-if="!g.ids.length" class="faint dt-none">Не указаны</p>
          <button v-for="id in g.ids" :key="id" class="dt-rel" @click="emit('centre', id)">
            <Avatar v-if="tree.person(id)" :person="tree.person(id)!" small />
            <span class="dt-rel-text"><span class="dt-rel-name">{{ tree.name(id) }}</span><span class="faint">{{ tree.years(id) }}</span></span>
          </button>
        </template>
      </aside>
    </div>
    <p v-if="!full" class="dt-hint">Нажмите на человека, чтобы построить древо от него. Стрелка на карточке открывает его страницу. Схему можно двигать мышью или прокруткой. Размер карточек не меняется.</p>
  </div>
</template>

<style scoped>
.dt { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; gap: 12px; height: calc((100dvh - 30px) / var(--ui-zoom, 1)); min-height: 520px; }
.dt-bar { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; }
.dt-group { display: flex; align-items: center; gap: 8px; }
.dt-label { font-size: 13px; font-weight: 600; color: var(--text-muted); }
.dt-seg { width: auto; }
.dt-seg button { min-width: 34px; padding-inline: 10px; white-space: nowrap; }
.dt-step { display: flex; align-items: center; background: var(--surface-alt); border-radius: 12px; padding: 3px; }
.dt-step button { width: 36px; height: 36px; border-radius: 9px; font-size: 20px; font-weight: 600; color: var(--text); }
.dt-step button:disabled { opacity: 0.35; }
.dt-step span { min-width: 28px; text-align: center; font-weight: 700; font-variant-numeric: tabular-nums; }
.dt-spacer { flex: 1; }
.dt-zoom { min-width: 44px; text-align: center; font-size: 13px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.dt-search { position: relative; display: flex; align-items: center; gap: 8px; width: 220px; height: 40px; padding: 0 12px; border-radius: 12px; border: 1px solid var(--border); background: var(--surface); color: var(--text-muted); }
.dt-search input { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--text); font-size: 14px; outline: none; }
.dt-hits { position: absolute; left: 0; right: 0; top: 44px; z-index: 5; margin: 0; padding: 6px; list-style: none; border-radius: 12px; background: var(--surface); border: 1px solid var(--border); box-shadow: 0 8px 24px rgb(0 0 0 / 0.25); }
.dt-roots { position: relative; }
.dt-roots-list { left: 0; right: auto; top: 44px; width: 340px; }
.dt-hits button { width: 100%; min-height: 40px; padding: 0 10px; border-radius: 8px; text-align: left; font-size: 14px; color: var(--text); }

.dt-main { position: relative; min-height: 0; height: 100%; }
.dt-view { height: 100%; min-height: 0; overflow: auto; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); cursor: grab; scrollbar-width: thin; }
.dt-view.grabbing { cursor: grabbing; user-select: none; }
.dt-pad { box-sizing: content-box; padding: 56px; }
.dt-canvas { position: relative; transform-origin: 0 0; }
.dt-lines { position: absolute; inset: 0; pointer-events: none; overflow: visible; }
.dt-lines path { fill: none; stroke: var(--text-muted); stroke-opacity: 0.45; stroke-width: 1.5; stroke-linejoin: round; }
.dt-lines path.hot { stroke: var(--accent); stroke-opacity: 1; stroke-width: 2.5; }
.dt-title { position: absolute; font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--text-muted); white-space: nowrap; }

.dt-card { position: absolute; width: 212px; height: 66px; display: flex; align-items: center; gap: 10px; padding: 8px 6px 8px 10px; border-radius: 14px; background: var(--surface); border: 1px solid var(--border); cursor: pointer; text-align: left; transition: transform 160ms var(--ease-out), box-shadow 160ms var(--ease-out); }
.dt-card.M { background: var(--male-soft); border-color: transparent; }
.dt-card.F { background: var(--female-soft); border-color: transparent; }
.dt-card.focus { border: 2px solid var(--accent); box-shadow: 0 2px 14px rgb(0 0 0 / 0.12); }
.dt-card.ex { opacity: 0.75; background: transparent; border: 2px dashed var(--border); }
.dt-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.dt-text { min-width: 0; flex: 1; display: grid; gap: 1px; }
.dt-name { font-weight: 600; font-size: 14px; line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.dt-me { margin-left: 6px; padding: 1px 7px; border-radius: 999px; background: var(--accent); color: var(--accent-ink); font-size: 11px; font-weight: 700; vertical-align: 1px; }
.dt-years { font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dt-open { flex: none; width: 28px; height: 40px; display: grid; place-items: center; border-radius: 8px; color: var(--text-muted); opacity: 0.7; }

.dt-side { position: absolute; top: 12px; right: 12px; bottom: 12px; width: 300px; z-index: 6; box-shadow: 0 12px 40px rgb(0 0 0 / 0.35); overflow: auto; padding: 14px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); display: grid; align-content: start; gap: 8px; scrollbar-width: thin; }
.dt-who { display: flex; align-items: center; gap: 12px; margin-bottom: 4px; }
.dt-who-text { min-width: 0; }
.dt-who-name { font-family: var(--font-name); font-size: 19px; font-weight: 600; line-height: 1.2; }
.dt-side-title { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; font-size: 13px; font-weight: 700; color: var(--text-muted); }
.dt-side-add { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
.dt-none { margin: 0 2px; font-size: 13px; }
.dt-rel { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 48px; padding: 4px 8px; border-radius: 12px; text-align: left; }
.dt-rel-text { display: grid; min-width: 0; font-size: 12px; }
.dt-rel-name { font-size: 14px; font-weight: 600; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.dt.full { position: fixed; inset: 0; z-index: 60; padding: 14px 18px; background: var(--bg); grid-template-rows: auto 1fr; }
.dt.full .dt-main { height: 100%; }
.dt.full .dt-view { height: 100%; min-height: 0; }
.dt-side-close { position: absolute; top: 8px; right: 8px; width: 36px; height: 36px; display: grid; place-items: center; border-radius: 10px; color: var(--text-muted); }
.mini-btn.on { background: var(--accent); color: var(--accent-ink); }

@media (hover: hover) {
  .dt-card:hover { transform: translateY(-1px); box-shadow: 0 4px 14px rgb(0 0 0 / 0.14); }
  .dt-open:hover { opacity: 1; background: color-mix(in srgb, var(--text) 10%, transparent); color: var(--text); }
  .dt-hits button:hover, .dt-rel:hover { background: var(--surface-alt); }
  .dt-step button:not(:disabled):hover { background: var(--surface); }
}
.dt-hint { margin: 0 4px; font-size: 13px; color: var(--text-muted); }
</style>
