<script setup lang="ts">
import { reactive, ref } from "vue";
import { dateRu } from "@/shared/format";
import { parseDate } from "@core/gedcom";
import { useAuth } from "@/stores/auth";
import { useSuggestions } from "@/stores/suggestions";
import { useTree } from "@/stores/tree";

/** Date and place of a marriage. The admin saves it; a family member sends it as a suggestion. */
const props = defineProps<{ personId: string; spouseId: string }>();
const emit = defineEmits<{ close: []; done: [sent: boolean] }>();
const tree = useTree();
const auth = useAuth();
const suggestions = useSuggestions();

const cur = tree.marriageOf(props.personId, props.spouseId);
const form = reactive({ date: cur?.date?.text ?? "", place: cur?.place ?? "", author: suggestions.savedAuthor() });
const show = ref(true);
const busy = ref(false);
const error = ref("");

function close() {
  show.value = false;
  setTimeout(() => emit("close"), 300);
}
async function save() {
  if (busy.value) return;
  if (!auth.isAdmin && !form.author.trim()) {
    error.value = "Напишите, как вас зовут";
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    if (auth.isAdmin) {
      await tree.marriage(props.personId, props.spouseId, { date: form.date, place: form.place });
    } else {
      await suggestions.submit({ person_id: props.personId, kind: "marriage", payload: { spouseId: props.spouseId, marriageDate: form.date, marriagePlace: form.place }, author: form.author.trim() });
    }
    emit("done", !auth.isAdmin);
    close();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось сохранить";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Transition name="sheet" appear>
    <div v-if="show" class="sheet-back" @click.self="close">
      <form class="sheet" @submit.prevent="save">
        <div class="sheet-grab"></div>
        <h2>Свадьба</h2>
        <p class="sub" style="margin: 0 0 4px">{{ tree.name(personId) }} и {{ tree.name(spouseId) }}</p>
        <template v-if="!auth.isAdmin">
          <label class="label">Ваше имя</label>
          <input v-model="form.author" class="input" autocomplete="name" />
        </template>
        <label class="label">Дата свадьбы</label>
        <input v-model="form.date" class="input" autocomplete="off" autocapitalize="characters" placeholder="7 MAY 1888, ABT 1920, 1936" />
        <div class="faint" style="margin: 4px 2px">{{ form.date ? `Распознано: ${dateRu(parseDate(form.date))}` : "День, месяц и год, или только год" }}</div>
        <label class="label">Место свадьбы</label>
        <input v-model="form.place" class="input" autocomplete="off" />
        <p v-if="error" class="err">{{ error }}</p>
        <div style="display: flex; gap: 10px; margin-top: 16px">
          <button type="button" class="btn ghost" style="flex: 1" @click="close">Отмена</button>
          <button class="btn" style="flex: 2" :disabled="busy">{{ busy ? "Сохраняем…" : auth.isAdmin ? "Сохранить" : "Отправить" }}</button>
        </div>
      </form>
    </div>
  </Transition>
</template>
