<script setup lang="ts">
import { computed } from "vue";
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
const spouses = computed(() => tree.spouses(props.focusId));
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
const hasAbove = computed(() => grand.value.some(Boolean) || parents.value.some(Boolean));
</script>

<template>
  <div class="hg">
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

    <div class="hg-row mid">
      <MiniCard :id="focusId" big active />
      <MiniCard v-for="s in spouses" :id="s" :key="s" :tag="tree.divorced(focusId, s) ? 'в разводе' : tree.person(s)?.sex === 'F' ? 'жена' : 'муж'" @click="emit('centre', s)" />
    </div>
    <div class="hg-actions">
      <button class="btn" @click="emit('open', focusId)">Открыть страницу</button>
      <button v-if="!auth.demo" class="chip-btn" @click="emit('add', focusId, 'child')">+ Ребёнок</button>
    </div>

    <template v-for="(lvl, i) in below" :key="i">
      <div class="hg-line"></div>
      <div class="hg-label">{{ LABELS[i] }} ({{ lvl.length }})</div>
      <div class="hg-row wrap"><MiniCard v-for="c in lvl" :id="c" :key="c" small @click="emit('centre', c)" /></div>
    </template>
    <p v-if="!below.length" class="hg-label" style="margin-top: 14px">Потомков в древе нет</p>
  </div>
</template>

<style scoped>
.hg { display: grid; justify-items: center; gap: 8px; padding-bottom: 8px; }
.hg-label { font-size: 13px; color: var(--text-muted); font-weight: 600; }
.hg-row { display: flex; gap: 8px; justify-content: center; align-items: flex-start; max-width: 100%; }
.hg-row.wrap { flex-wrap: wrap; }
.hg-row.mid { gap: 12px; }
.hg-gap { width: 82px; }
.hg-line { width: 2px; height: 18px; background: var(--border); }
.hg-add { width: 82px; min-height: 96px; border: 2px dashed var(--accent); border-radius: 14px; color: var(--accent); font-weight: 600; font-size: 13px; }
.hg-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
</style>
