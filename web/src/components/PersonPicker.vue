<script setup lang="ts">
import { computed, ref } from "vue";
import Avatar from "@/components/Avatar.vue";
import { useTree } from "@/stores/tree";

/** Pick one person by typing a name. Shows the chosen person, with a button to change. */
const props = defineProps<{ modelValue: string | null; label: string }>();
const emit = defineEmits<{ "update:modelValue": [string | null] }>();
const tree = useTree();
const q = ref("");
const hits = computed(() => tree.search(q.value, 6));
const chosen = computed(() => tree.person(props.modelValue ?? undefined));
function pick(id: string) {
  emit("update:modelValue", id);
  q.value = "";
}
</script>

<template>
  <div>
    <div class="faint" style="margin: 0 4px 4px">{{ label }}</div>
    <div v-if="chosen" class="row" style="cursor: default">
      <Avatar :person="chosen" />
      <div class="main">
        <div class="name">{{ tree.name(chosen.id) }}</div>
        <div class="meta">{{ tree.years(chosen.id) }}</div>
      </div>
      <button class="mini-btn" @click="emit('update:modelValue', null)">Другой</button>
    </div>
    <template v-else>
      <label class="search"><input v-model="q" type="search" placeholder="Начните вводить фамилию" autocomplete="off" /></label>
      <button v-for="p in hits" :key="p.id" class="row" style="width: 100%; text-align: left" @click="pick(p.id)">
        <Avatar :person="p" />
        <div class="main">
          <div class="name">{{ tree.name(p.id) }}</div>
          <div class="meta">{{ tree.years(p.id) }}</div>
        </div>
      </button>
    </template>
  </div>
</template>
