<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { listAlbumNames } from "@/shared/api";
import { useAuth } from "@/stores/auth";

/** Pick a photo album: existing ones as buttons, "no album", or a new one. A new name that matches an existing one (any letter case) uses the existing album. */
const props = defineProps<{ modelValue: string; extra?: string[] }>();
const emit = defineEmits<{ "update:modelValue": [string] }>();
const auth = useAuth();
const names = ref<string[]>([]);
const adding = ref(false);
const draft = ref("");

onMounted(async () => {
  try {
    names.value = await listAlbumNames(await auth.accessToken());
  } catch {
    names.value = [];
  }
});
const all = computed(() => {
  const set = new Set([...names.value, ...(props.extra ?? [])].filter(Boolean));
  if (props.modelValue) set.add(props.modelValue);
  return [...set].sort((a, b) => a.localeCompare(b, "ru"));
});
function choose(n: string) {
  emit("update:modelValue", n);
  adding.value = false;
}
function addNew() {
  const t = draft.value.trim().replace(/\s+/g, " ");
  if (!t) return;
  const same = all.value.find((x) => x.toLowerCase() === t.toLowerCase());
  choose(same ?? t);
  draft.value = "";
}
</script>

<template>
  <div>
    <div class="chips-wrap">
      <button type="button" class="chip-btn" :class="{ on: modelValue === '' && !adding }" @click="choose('')">Без альбома</button>
      <button v-for="n in all" :key="n" type="button" class="chip-btn" :class="{ on: modelValue === n }" @click="choose(n)">{{ n }}</button>
      <button type="button" class="chip-btn" :class="{ on: adding }" @click="adding = true">+ Новый альбом</button>
    </div>
    <div v-if="adding" style="display: flex; gap: 8px; margin-top: 8px">
      <input v-model="draft" class="input" style="margin: 0; flex: 1" maxlength="60" autocomplete="off" placeholder="Название альбома" @keyup.enter="addNew" />
      <button type="button" class="btn" style="min-width: 96px" @click="addNew">Готово</button>
    </div>
  </div>
</template>

<style scoped>
.chips-wrap { display: flex; flex-wrap: wrap; gap: 8px; }
</style>
