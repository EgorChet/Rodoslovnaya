<script setup lang="ts">
import Avatar from "@/components/Avatar.vue";
import { useTree } from "@/stores/tree";

/** A person as a small card: photo, short name, years. Used by the family-card and hourglass views. */
defineProps<{ id: string; big?: boolean; small?: boolean; tag?: string; active?: boolean; ex?: boolean }>();
const tree = useTree();
</script>

<template>
  <button v-if="tree.person(id)" class="mc" :class="[tree.person(id)!.sex, { big, small, active, ex }]">
    <Avatar :person="tree.person(id)!" :big="big" :small="small" />
    <span class="mc-name">{{ tree.person(id)!.given.split(" ")[0] }}<br />{{ tree.person(id)!.surname }}</span>
    <span class="mc-years">{{ tree.years(id) }}</span>
    <span v-if="tag" class="mc-tag">{{ tag }}</span>
  </button>
</template>

<style scoped>
.mc { display: grid; justify-items: center; align-content: start; gap: 4px; width: 104px; padding: 10px 6px; border-radius: 16px; background: var(--surface); border: 1px solid var(--border); text-align: center; position: relative; transition: transform 160ms var(--ease-out); }
.mc:active { transform: scale(0.96); }
.mc.M { background: var(--male-soft); border-color: transparent; }
.mc.F { background: var(--female-soft); border-color: transparent; }
.mc.active { border: 2px solid var(--accent); }
.mc.small { width: 82px; padding: 8px 4px; gap: 2px; border-radius: 14px; }
.mc.small .mc-name { font-size: 11px; overflow-wrap: normal; }
.mc.small .mc-years { font-size: 11px; }
.mc.ex { opacity: 0.7; background: transparent; border: 2px dashed var(--border); }
.mc.ex .mc-tag { color: var(--text-muted); }
.mc.big { width: 150px; padding: 14px 8px; }
.mc-name { font-weight: 600; font-size: 14px; line-height: 1.25; overflow-wrap: anywhere; }
.mc.big .mc-name { font-family: var(--font-name); font-size: 17px; }
.mc-years { font-size: 12px; color: var(--text-muted); }
.mc-tag { font-size: 11px; font-weight: 700; color: var(--accent); }
</style>
