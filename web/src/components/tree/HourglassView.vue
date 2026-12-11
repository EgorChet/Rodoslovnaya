<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ancestorDepth } from "@core/events";
import Icon from "@/components/Icon.vue";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";
import MiniCard from "./MiniCard.vue";

/** Hourglass: grandparents and parents above, the person and spouse in the middle, children, grandchildren below. */
const props = defineProps<{ focusId: string }>();
const emit = defineEmits<{ centre: [string]; open: [string]; add: [string, "father" | "mother" | "child" | "spouse"] }>();
const tree = useTree();
const auth = useAuth();

const parents = computed(() => tree.fatherMother(props.focusId));
const grand = computed(() => parents.value.flatMap((p) => (p ? tree.fatherMother(p) : [undefined, undefined])));
/** Current wife or husband first, former ones after. */
const spouses = computed(() => [...tree.spouses(props.focusId)].sort((a, b) => Number(tree.divorced(props.focusId, a)) - Number(tree.divorced(props.focusId, b))));
const spouseLabel = computed(() => {
  if (spouses.value.length > 1) return "Супруги";
  const s = spouses.value[0];
  const f = tree.person(s)?.sex === "F";
  return tree.divorced(props.focusId, s) ? (f ? "Бывшая жена" : "Бывший муж") : f ? "Жена" : "Муж";
});
const spouseTag = (s: string) => {
  const f = tree.person(s)?.sex === "F";
  return tree.divorced(props.focusId, s) ? (f ? "бывшая жена" : "бывший муж") : f ? "жена" : "муж";
};
/** Each marriage with its own children, so it is clear which child is from which wife (or husband). Current marriage first. */
const marriages = computed(() => {
  const t = tree.tree;
  const me = tree.person(props.focusId);
  if (!t || !me) return [];
  const out: { fid: string; partner?: string; divorced: boolean; kids: string[] }[] = [];
  for (const fid of me.spouseFamilyIds) {
    const f = t.families[fid];
    if (!f) continue;
    const partner = f.husbandId === props.focusId ? f.wifeId : f.husbandId;
    if (!partner && !f.childIds.length) continue;
    out.push({ fid, partner, divorced: Boolean(f.divorced), kids: f.childIds });
  }
  return out.sort((a, b) => Number(a.divorced) - Number(b.divorced));
});
const marriageTitle = (m: { partner?: string; divorced: boolean }) => {
  if (!m.partner) return "Второй родитель не указан";
  const f = tree.person(m.partner)?.sex === "F";
  return m.divorced ? (f ? "Бывшая жена" : "Бывший муж") : f ? "Жена" : "Муж";
};
const below = computed(() => {
  const levels: string[][] = [];
  let cur = [props.focusId];
  const seen = new Set([props.focusId]);
  for (let d = 0; d < 4; d++) {
    const next: string[] = [];
    for (const id of cur) for (const c of tree.children(id)) if (!seen.has(c)) (seen.add(c), next.push(c));
    if (!next.length) break;
    levels.push(next);
    cur = next;
  }
  return levels;
});
const LABELS = ["Дети", "Внуки", "Правнуки", "Праправнуки"];

// more ancestors on request: great-grandparents, then one more generation each press
const UP_LABELS: Record<number, string> = { 3: "Прадеды и прабабушки", 4: "Прапрадеды", 5: "Прапрапрадеды", 6: "Ещё дальше" };
const depth = computed(() => (tree.tree ? ancestorDepth(tree.tree, props.focusId) : 0));
const up = ref(2);
watch(() => props.focusId, () => (up.value = 2));
const extra = computed(() => {
  const out: { g: number; ids: string[] }[] = [];
  let level: (string | undefined)[] = grand.value;
  for (let g = 3; g <= up.value; g++) {
    const next: (string | undefined)[] = [];
    for (const id of level) next.push(...(id ? tree.fatherMother(id) : [undefined, undefined]));
    out.unshift({ g, ids: next.filter((x): x is string => Boolean(x)) });
    level = next;
  }
  return out; // the farthest generation first, as it is drawn from the top
});
const canMore = computed(() => up.value < Math.min(depth.value, 6));
const tooYoung = computed(() => {
  const y = tree.person(props.focusId)?.birth?.date?.year;
  return Boolean(y && !tree.person(props.focusId)?.death && new Date().getFullYear() - y < 16);
});
const hasAbove = computed(() => grand.value.some(Boolean) || parents.value.some(Boolean));
</script>

<template>
  <div class="hg">
    <button v-if="canMore" class="chip-btn hg-more" @click="up++">▲ Ещё предки: {{ UP_LABELS[up + 1].toLowerCase() }}</button>
    <button v-if="up > 2" class="chip-btn hg-more" @click="up = 2">▼ Свернуть</button>
    <template v-for="e in extra" :key="e.g">
      <div class="hg-label">{{ UP_LABELS[e.g] }} ({{ e.ids.length }})</div>
      <div class="hg-row wrap"><MiniCard v-for="id in e.ids" :id="id" :key="id" small @click="emit('centre', id)" /></div>
      <div class="hg-line"></div>
    </template>
    <template v-if="hasAbove">
      <template v-if="grand.some(Boolean)">
        <div class="hg-label">Бабушки и дедушки</div>
        <div class="hg-row">
          <template v-for="(g, i) in grand" :key="i">
            <MiniCard v-if="g" :id="g" small @click="emit('centre', g)" />
            <div v-else class="hg-gap"></div>
          </template>
        </div>
        <div class="hg-line"></div>
      </template>
      <div class="hg-label">Родители</div>
      <div class="hg-row">
        <template v-for="(p, i) in parents" :key="i">
          <MiniCard v-if="p" :id="p" small @click="emit('centre', p)" />
          <button v-else-if="!auth.demo" class="hg-add" @click="emit('add', focusId, i === 0 ? 'father' : 'mother')">+ {{ i === 0 ? "отец" : "мать" }}</button>
        </template>
      </div>
      <div class="hg-line"></div>
    </template>
    <div v-else-if="!auth.demo" class="hg-row">
      <button class="hg-add" @click="emit('add', focusId, 'father')">+ отец</button>
      <button class="hg-add" @click="emit('add', focusId, 'mother')">+ мать</button>
    </div>

    <div class="hg-row mid"><MiniCard :id="focusId" big active /></div>
    <div class="hg-actions">
      <button class="btn" @click="emit('open', focusId)">Открыть страницу</button>
      <button v-if="!auth.demo" class="chip-btn" @click="emit('add', focusId, 'child')">+ Ребёнок</button>
    </div>

    <!-- one block per marriage: the wife (or husband) and her own children below -->
    <template v-if="marriages.length">
      <div class="hg-line"></div>
      <div v-for="m in marriages" :key="m.fid" class="hg-fam" :class="{ ex: m.divorced }">
        <div class="hg-fam-title">{{ marriageTitle(m) }}</div>
        <MiniCard v-if="m.partner" :id="m.partner" small :tag="spouseTag(m.partner)" :ex="m.divorced" @click="emit('centre', m.partner)" />
        <div class="hg-line short"></div>
        <div class="hg-label">{{ m.kids.length ? `Дети от этого брака (${m.kids.length})` : "Детей в этом браке нет" }}</div>
        <div v-if="m.kids.length" class="hg-row wrap"><MiniCard v-for="c in m.kids" :id="c" :key="c" small @click="emit('centre', c)" /></div>
      </div>
    </template>
    <button v-else-if="!auth.demo && !tooYoung" class="chip-btn" @click="emit('add', focusId, 'spouse')">+ Супруг(а)</button>

    <template v-for="(lvl, i) in below.slice(1)" :key="i">
      <div class="hg-line"></div>
      <div class="hg-label">{{ LABELS[i + 1] }} ({{ lvl.length }})</div>
      <div class="hg-row wrap"><MiniCard v-for="c in lvl" :id="c" :key="c" small @click="emit('centre', c)" /></div>
    </template>
    <p v-if="!below.length && !marriages.length" class="hg-label" style="margin-top: 14px">Потомков в древе нет</p>
  </div>
</template>

<style scoped>
.hg { display: grid; justify-items: center; gap: 8px; padding-bottom: 8px; }
.hg-label { font-size: 13px; color: var(--text-muted); font-weight: 600; }
.hg-row { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; align-items: flex-start; max-width: 100%; }
.hg-row.wrap { flex-wrap: wrap; }
.hg-row.mid { gap: 12px; }
.hg-gap { width: 82px; }
.hg-line { width: 2px; height: 18px; background: var(--border); }
.hg-add { width: 82px; min-height: 96px; border: 2px dashed var(--accent); border-radius: 14px; color: var(--accent); font-weight: 600; font-size: 13px; }
.hg-fam { width: 100%; max-width: 380px; display: grid; justify-items: center; gap: 8px; padding: 12px 8px 14px; border: 2px solid var(--border); border-radius: 18px; background: var(--surface-alt); }
.hg-fam + .hg-fam { margin-top: 4px; }
.hg-fam.ex { border-style: dashed; background: transparent; }
.hg-fam-title { font-size: 13px; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; color: var(--accent); }
.hg-fam.ex .hg-fam-title { color: var(--text-muted); }
.hg-line.short { height: 12px; }
.hg-more { margin-bottom: 4px; max-width: 100%; white-space: normal; text-align: center; }
.hg { max-width: 100%; }
.hg-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
</style>
