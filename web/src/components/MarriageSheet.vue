<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import DateField from "@/components/DateField.vue";
import { placeChips } from "@/shared/places";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/** Date and place of a marriage. The admin saves it; a family member sends it as a suggestion. */
const props = defineProps<{ personId: string; spouseId: string }>();
const emit = defineEmits<{ close: []; done: [] }>();
const tree = useTree();
const chips = computed(() => placeChips(tree.tree, props.personId));
const auth = useAuth();

const cur = tree.marriageOf(props.personId, props.spouseId);
const form = reactive({ date: cur?.date?.text ?? "", place: cur?.place ?? "", divorced: tree.divorced(props.personId, props.spouseId), author: auth.actor });
const show = ref(true);
const busy = ref(false);
const error = ref("");
const dateError = ref("");

function close() {
  show.value = false;
  setTimeout(() => emit("close"), 300);
}
async function save() {
  if (busy.value) return;
  if (!auth.isAdmin && !auth.isBranch && !form.author.trim() && !auth.actor) {
    error.value = "Напишите, как вас зовут";
    return;
  }
  if (dateError.value) {
    error.value = `Проверьте дату: ${dateError.value}`;
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    if (!auth.isAdmin && !auth.isBranch && form.author.trim()) auth.setActor(form.author);
    await tree.marriage(props.personId, props.spouseId, { date: form.date, place: form.place, divorced: form.divorced });
    emit("done");
    close();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось сохранить";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
  <Transition name="sheet" appear>
    <div v-if="show" class="sheet-back" @click.self="close">
      <form class="sheet" @submit.prevent="save">
        <div class="sheet-grab"></div>
        <h2>Брак</h2>
        <p class="sub" style="margin: 0 0 4px">{{ tree.name(personId) }} и {{ tree.name(spouseId) }}</p>
        <template v-if="!auth.isAdmin && !auth.isBranch && !auth.actor">
          <label class="label">Ваше имя</label>
          <input v-model="form.author" class="input" autocomplete="name" />
        </template>
        <label class="label">Сейчас они</label>
        <div class="seg">
          <button type="button" :class="{ on: !form.divorced }" @click="form.divorced = false">В браке</button>
          <button type="button" :class="{ on: form.divorced }" @click="form.divorced = true">В разводе</button>
        </div>
        <DateField v-model="form.date" label="Дата свадьбы" @error="(m) => (dateError = m)" />
        <label class="label">Место свадьбы</label>
        <input v-model="form.place" class="input" autocomplete="off" />
        <div v-if="chips.length" class="tag-chips">
          <button v-for="c in chips" :key="c.value" type="button" class="chip-btn" @click="form.place = c.value">{{ c.label }}</button>
        </div>
        <p v-if="error" class="err">{{ error }}</p>
        <div style="display: flex; gap: 10px; margin-top: 16px">
          <button type="button" class="btn ghost" style="flex: 1" @click="close">Отмена</button>
          <button class="btn" style="flex: 2" :disabled="busy">{{ busy ? "Сохраняем…" : "Сохранить" }}</button>
        </div>
      </form>
    </div>
  </Transition>
  </Teleport>
</template>
