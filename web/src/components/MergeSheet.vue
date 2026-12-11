<script setup lang="ts">
import { computed, ref } from "vue";
import type { Person } from "@core/types";
import PersonRow from "@/components/PersonRow.vue";
import { useTree } from "@/stores/tree";

/** Admin: merge a duplicate into the open person. Relatives move over, the duplicate is deleted. */
const props = defineProps<{ person: Person }>();
const emit = defineEmits<{ close: []; done: [] }>();
const tree = useTree();

const show = ref(true);
const query = ref("");
const picked = ref<string | null>(null);
const busy = ref(false);
const error = ref("");
const results = computed(() => tree.search(query.value, 12).filter((p) => p.id !== props.person.id));

function close() {
  show.value = false;
  setTimeout(() => emit("close"), 300);
}
async function merge() {
  if (!picked.value || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await tree.merge(props.person.id, picked.value);
    emit("done");
    close();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось объединить";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
  <Transition name="sheet" appear>
    <div v-if="show" class="sheet-back" @click.self="close">
      <div class="sheet">
        <div class="sheet-grab"></div>
        <h2>Объединить с дублем</h2>
        <p class="sub" style="margin: 0 0 8px">Остаётся: {{ tree.name(person.id) }} {{ tree.years(person.id) }}. Найдите дубль: он будет удалён, а его родные перейдут сюда.</p>

        <template v-if="!picked">
          <label class="search">
            <input v-model="query" type="search" placeholder="Имя или фамилия дубля" autocomplete="off" autocapitalize="off" />
          </label>
          <button v-for="p in results" :key="p.id" class="pick" @click="picked = p.id"><PersonRow :id="p.id" as="div" /></button>
          <p v-if="query.trim() && !results.length" class="sub pad">Никого не нашли.</p>
        </template>

        <template v-else>
          <div class="section-title" style="margin-top: 12px">Будет удалён и объединён</div>
          <PersonRow :id="picked" as="div" />
          <p v-if="error" class="err">{{ error }}</p>
          <div style="display: flex; gap: 10px; margin-top: 16px">
            <button class="btn ghost" style="flex: 1" :disabled="busy" @click="picked = null">Назад</button>
            <button class="btn" style="flex: 2" :disabled="busy" @click="merge">{{ busy ? "Объединяем…" : "Объединить" }}</button>
          </div>
        </template>
      </div>
    </div>
  </Transition>
  </Teleport>
</template>
