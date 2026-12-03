<script setup lang="ts">
import { computed, ref } from "vue";
import { useTree } from "@/stores/tree";

/** Choose several people (who is on a photo): chosen ones are chips, the rest are found by typing a name. */
const props = defineProps<{ modelValue: string[]; suggest?: string[] }>();
const emit = defineEmits<{ "update:modelValue": [string[]] }>();
const tree = useTree();
const q = ref("");
const hits = computed(() => tree.search(q.value, 6).filter((p) => !props.modelValue.includes(p.id)));
const quick = computed(() => (props.suggest ?? []).filter((id) => !props.modelValue.includes(id) && tree.person(id)).slice(0, 8));
function add(id: string) {
  emit("update:modelValue", [...props.modelValue, id]);
  q.value = "";
}
function remove(id: string) {
  emit("update:modelValue", props.modelValue.filter((x) => x !== id));
}
</script>

<template>
  <div>
    <div v-if="modelValue.length" class="tag-chips">
      <span v-for="id in modelValue" :key="id" class="chip tag">
        {{ tree.name(id) }}
        <button type="button" :aria-label="`Убрать: ${tree.name(id)}`" @click="remove(id)">✕</button>
      </span>
    </div>
    <div v-if="quick.length" style="margin: 6px 0 4px">
      <div class="faint" style="margin: 0 2px 4px">Часто бывают на таких фото (нажмите, чтобы добавить):</div>
      <div class="tag-chips">
        <button v-for="id in quick" :key="id" type="button" class="chip-btn" @click="add(id)">+ {{ tree.name(id) }}</button>
      </div>
    </div>
    <input v-model="q" class="input" autocomplete="off" :placeholder="modelValue.length ? 'Добавить ещё человека' : 'Начните вводить имя'" />
    <button v-for="p in hits" :key="p.id" type="button" class="pick" @click="add(p.id)">
      <span class="row plain" style="min-height: 48px"><span class="main"><span class="name">{{ tree.name(p.id) }}</span> <span class="meta">{{ tree.years(p.id) }}</span></span></span>
    </button>
  </div>
</template>
