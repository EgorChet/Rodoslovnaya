<script setup lang="ts">
import { computed } from "vue";
import Icon from "@/components/Icon.vue";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";
import MiniCard from "./MiniCard.vue";

/**
 * "Family card": the person in the middle, parents above, spouse beside, siblings in a row, children below.
 * Tap anybody to make them the middle one.
 */
const props = defineProps<{ focusId: string }>();
const emit = defineEmits<{ centre: [string]; open: [string]; add: [string, "father" | "mother" | "child" | "spouse"] }>();
const tree = useTree();
const auth = useAuth();
const parents = computed(() => tree.fatherMother(props.focusId));
const spouses = computed(() => tree.spouses(props.focusId));
const siblings = computed(() => tree.siblings(props.focusId));
const children = computed(() => tree.children(props.focusId));
const canEdit = computed(() => !auth.demo);
</script>

<template>
  <div class="fc">
    <div class="fc-label">Родители</div>
    <div class="fc-row">
      <template v-for="(pid, i) in parents" :key="i">
        <MiniCard v-if="pid" :id="pid" :tag="i === 0 ? 'отец' : 'мать'" @click="emit('centre', pid)" />
        <button v-else-if="canEdit" class="fc-add" @click="emit('add', focusId, i === 0 ? 'father' : 'mother')">
          <Icon name="plus" :size="22" /><span>{{ i === 0 ? "Добавить отца" : "Добавить мать" }}</span>
        </button>
        <div v-else class="fc-none">{{ i === 0 ? "Отец не указан" : "Мать не указана" }}</div>
      </template>
    </div>
    <div class="fc-line"></div>

    <div class="fc-row">
      <MiniCard :id="focusId" big active />
      <MiniCard v-for="s in spouses" :id="s" :key="s" :tag="tree.divorced(focusId, s) ? 'в разводе' : tree.person(s)?.sex === 'F' ? 'жена' : 'муж'" @click="emit('centre', s)" />
    </div>
    <div class="fc-actions">
      <button class="btn" @click="emit('open', focusId)">Открыть страницу</button>
      <button v-if="canEdit" class="chip-btn" @click="emit('add', focusId, 'spouse')">+ Супруг(а)</button>
    </div>

    <template v-if="siblings.length">
      <div class="fc-label">Братья и сёстры</div>
      <div class="fc-scroll">
        <MiniCard v-for="s in siblings" :id="s" :key="s" @click="emit('centre', s)" />
      </div>
    </template>

    <div class="fc-line"></div>
    <div class="fc-label">Дети</div>
    <div v-if="children.length" class="fc-row wrap">
      <MiniCard v-for="c in children" :id="c" :key="c" @click="emit('centre', c)" />
    </div>
    <div v-else class="fc-none">Детей в древе нет</div>
    <div v-if="canEdit" class="fc-actions"><button class="chip-btn" @click="emit('add', focusId, 'child')">+ Ребёнок</button></div>
  </div>
</template>

<style scoped>
.fc { display: grid; justify-items: center; gap: 8px; padding-bottom: 8px; }
.fc-label { font-size: 13px; color: var(--text-muted); font-weight: 600; margin-top: 6px; }
.fc-row { display: flex; gap: 12px; justify-content: center; align-items: flex-start; }
.fc-row.wrap { flex-wrap: wrap; }
.fc-scroll { display: flex; gap: 10px; max-width: 100%; overflow-x: auto; padding: 2px 4px 8px; -webkit-overflow-scrolling: touch; }
.fc-scroll > * { flex: none; }
.fc-line { width: 2px; height: 20px; background: var(--border); }
.fc-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: center; }
.fc-add { width: 104px; min-height: 124px; border: 2px dashed var(--accent); border-radius: 16px; color: var(--accent); display: grid; place-content: center; justify-items: center; gap: 6px; font-weight: 600; font-size: 13px; padding: 8px; text-align: center; }
.fc-none { color: var(--text-faint); font-size: 14px; padding: 8px; }
</style>
