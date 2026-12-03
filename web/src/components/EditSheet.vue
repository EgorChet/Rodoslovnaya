<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import type { Relation } from "@core/edit";
import type { Person } from "@core/types";
import { dateRu } from "@/shared/format";
import { useSuggestions } from "@/stores/suggestions";
import { useTree } from "@/stores/tree";

/** Bottom sheet: edit a person, or add a relative of `person`. */
const props = defineProps<{ person: Person; mode: "edit" | Relation; suggest?: boolean }>();
const emit = defineEmits<{ close: []; saved: [id?: string]; sent: [] }>();
const tree = useTree();
const suggestions = useSuggestions();

const isEdit = computed(() => props.mode === "edit");
const title = computed(
  () => ({ edit: "Изменить", father: "Добавить отца", mother: "Добавить мать", child: "Добавить ребёнка", spouse: "Добавить супруга(у)" })[props.mode],
);

const p = props.person;
const form = reactive({
  given: isEdit.value ? p.given : "",
  surname: isEdit.value ? p.surname : props.mode === "child" && p.sex === "M" ? p.surname : "",
  marriedName: isEdit.value ? p.marriedName ?? "" : "",
  sex: (isEdit.value ? p.sex : props.mode === "father" ? "M" : props.mode === "mother" ? "F" : "U") as "M" | "F" | "U",
  birthDate: isEdit.value ? (p.birth?.date ? gedcomOf(p) : "") : "",
  birthPlace: isEdit.value ? p.birth?.place ?? "" : "",
  deceased: isEdit.value ? Boolean(p.death) : false,
  deathDate: isEdit.value ? (p.death?.date?.text ?? "") : "",
  deathPlace: isEdit.value ? p.death?.place ?? "" : "",
  hideDeath: isEdit.value ? Boolean(p.hideDeath) : false,
  notes: isEdit.value ? p.notes.join("\n\n") : "",
  marriageDate: "",
  marriagePlace: "",
  author: suggestions.savedAuthor(),
});

function gedcomOf(x: Person): string {
  return x.birth?.date?.text ?? "";
}

const show = ref(true);
function close() {
  show.value = false;
  setTimeout(() => emit("close"), 300);
}

/** Swipe down on the grab handle: 1:1 while the finger is down, then dismiss on distance or velocity. */
const sheetEl = ref<HTMLElement | null>(null);
let startY = 0;
let lastY = 0;
let lastT = 0;
let velocity = 0;
function dragStart(e: PointerEvent) {
  startY = lastY = e.clientY;
  lastT = e.timeStamp;
  velocity = 0;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  if (sheetEl.value) sheetEl.value.style.transition = "none";
}
function dragMove(e: PointerEvent) {
  if (!sheetEl.value || !(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return;
  const dy = Math.max(0, e.clientY - startY);
  velocity = (e.clientY - lastY) / Math.max(1, e.timeStamp - lastT);
  lastY = e.clientY;
  lastT = e.timeStamp;
  sheetEl.value.style.transform = `translateY(${dy}px)`;
}
function dragEnd(e: PointerEvent) {
  const el = sheetEl.value;
  if (!el) return;
  const dy = Math.max(0, e.clientY - startY);
  el.style.transition = "";
  if (dy > el.offsetHeight * 0.35 || velocity > 0.5) {
    el.style.transform = "translateY(100%)";
    close();
  } else {
    el.style.transform = "";
  }
}

const busy = ref(false);
const error = ref("");
const hint = computed(() => (form.birthDate ? `Распознано: ${dateRu(parseHint(form.birthDate))}` : "Например: 12 FEB 1889, ABT 1869, 1906"));

import { parseDate } from "@core/gedcom";
function parseHint(s: string) {
  return parseDate(s);
}

async function save() {
  if (busy.value) return;
  if (!form.given.trim() && !form.surname.trim()) {
    error.value = "Укажите хотя бы имя или фамилию";
    return;
  }
  if (props.suggest && !form.author.trim()) {
    error.value = "Напишите, как вас зовут, чтобы я знал, от кого правка";
    return;
  }
  busy.value = true;
  error.value = "";
  const data = {
    given: form.given,
    surname: form.surname,
    marriedName: form.marriedName,
    sex: form.sex,
    birthDate: form.birthDate,
    birthPlace: form.birthPlace,
    deceased: form.deceased,
    deathDate: form.deceased ? form.deathDate : "",
    deathPlace: form.deceased ? form.deathPlace : "",
    hideDeath: form.deceased && form.hideDeath,
    notes: form.notes.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean),
    ...(props.mode === "spouse" ? { marriageDate: form.marriageDate, marriagePlace: form.marriagePlace } : {}),
  };
  try {
    if (props.suggest) {
      let payload: Record<string, unknown> = { ...data };
      delete payload.hideDeath;
      if (isEdit.value) {
        const orig: Record<string, unknown> = {
          given: p.given, surname: p.surname, marriedName: p.marriedName ?? "", sex: p.sex,
          birthDate: gedcomOf(p), birthPlace: p.birth?.place ?? "", deceased: Boolean(p.death),
          deathDate: p.death?.date?.text ?? "", deathPlace: p.death?.place ?? "", notes: p.notes,
        };
        payload = Object.fromEntries(Object.entries(payload).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(orig[k])));
        if (!Object.keys(payload).length) throw new Error("Вы ничего не изменили");
      }
      await suggestions.submit({ person_id: p.id, kind: isEdit.value ? "edit" : "add", relation: isEdit.value ? undefined : (props.mode as Relation), payload, author: form.author.trim() });
      emit("sent");
      close();
      return;
    }
    if (isEdit.value) {
      await tree.patch(p.id, data);
      emit("saved");
    } else {
      const id = await tree.addRelative(p.id, props.mode as Relation, data);
      emit("saved", id);
    }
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
    <form ref="sheetEl" class="sheet" @submit.prevent="save">
      <div class="sheet-grab" @pointerdown="dragStart" @pointermove="dragMove" @pointerup="dragEnd" @pointercancel="dragEnd"></div>
      <h2>{{ title }}</h2>
      <template v-if="suggest">
        <p class="sub" style="margin: 0 0 4px">Это предложение: я проверю и добавлю в дерево. Пишите то, что знаете, остальное оставьте пустым.</p>
        <label class="label">Ваше имя</label>
        <input v-model="form.author" class="input" autocomplete="name" placeholder="Например: бабушка Галя" />
      </template>
      <p v-if="!isEdit" class="sub" style="margin: 0 0 6px">Для: {{ tree.name(person.id) }}</p>

      <label class="label">Имя (и отчество)</label>
      <input v-model="form.given" class="input" autocomplete="off" />
      <label class="label">Фамилия</label>
      <input v-model="form.surname" class="input" autocomplete="off" />
      <label class="label">Фамилия в браке (необязательно)</label>
      <input v-model="form.marriedName" class="input" autocomplete="off" />

      <label class="label">Пол</label>
      <div class="seg">
        <button type="button" :class="{ on: form.sex === 'M' }" @click="form.sex = 'M'">Мужской</button>
        <button type="button" :class="{ on: form.sex === 'F' }" @click="form.sex = 'F'">Женский</button>
      </div>

      <label class="label">Дата рождения</label>
      <input v-model="form.birthDate" class="input" autocomplete="off" autocapitalize="characters" placeholder="12 FEB 1889" />
      <div class="faint" style="margin: 4px 2px">{{ hint }}</div>
      <label class="label">Место рождения</label>
      <input v-model="form.birthPlace" class="input" autocomplete="off" />

      <label class="label" style="display: flex; align-items: center; gap: 10px; margin-top: 16px">
        <input v-model="form.deceased" type="checkbox" style="width: 22px; height: 22px" /> Умер(ла)
      </label>
      <template v-if="form.deceased">
        <label class="label">Дата смерти</label>
        <input v-model="form.deathDate" class="input" autocomplete="off" autocapitalize="characters" />
        <label class="label">Место смерти</label>
        <input v-model="form.deathPlace" class="input" autocomplete="off" />
        <label v-if="!suggest" class="label" style="display: flex; align-items: flex-start; gap: 10px; margin-top: 14px">
          <input v-model="form.hideDeath" type="checkbox" style="width: 22px; height: 22px; flex: none" />
          <span>Скрыть смерть в приложении: без даты, места и напоминаний. Данные остаются в базе.</span>
        </label>
      </template>

      <template v-if="mode === 'spouse'">
        <label class="label">Дата свадьбы (необязательно)</label>
        <input v-model="form.marriageDate" class="input" autocomplete="off" autocapitalize="characters" placeholder="7 MAY 1888" />
        <label class="label">Место свадьбы</label>
        <input v-model="form.marriagePlace" class="input" autocomplete="off" />
      </template>

      <label class="label">Заметки (абзацы разделяйте пустой строкой)</label>
      <textarea v-model="form.notes" class="textarea" />

      <p v-if="error" class="err">{{ error }}</p>
      <div style="display: flex; gap: 10px; margin-top: 16px">
        <button type="button" class="btn ghost" style="flex: 1" @click="close">Отмена</button>
        <button class="btn" style="flex: 2" :disabled="busy">{{ busy ? "Сохраняем…" : "Сохранить" }}</button>
      </div>
    </form>
  </div>
  </Transition>
</template>
