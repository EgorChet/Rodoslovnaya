<script setup lang="ts">
import { diedWord } from "@/shared/format";
import { computed, reactive, ref, watch } from "vue";
import type { Relation } from "@core/edit";
import type { Person } from "@core/types";
import { suggestPlaces } from "@core/quiz";
import DateField from "@/components/DateField.vue";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/** Bottom sheet: edit a person, or add a relative of `person`. */
const props = defineProps<{ person: Person; mode: "edit" | Relation }>();
const emit = defineEmits<{ close: []; saved: [id?: string] }>();
const tree = useTree();
const auth = useAuth();

const isEdit = computed(() => props.mode === "edit");
const title = computed(
  () => ({ edit: "Изменить", father: "Добавить отца", mother: "Добавить мать", child: "Добавить ребёнка", spouse: "Добавить супруга(у)" })[props.mode],
);

const p = props.person;
const form = reactive({
  given: isEdit.value ? p.given : "",
  surname: isEdit.value ? p.surname : props.mode === "child" && p.sex === "M" ? p.surname : props.mode === "father" ? (p.sex === "F" ? p.surname.replace(/(ая|а)$/, "") : p.surname) : "",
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
  author: auth.actor,
  divorced: false,
  withSpouse: tree.spouses(props.person.id)[0] ?? "none",
});

/** Places of this person's own relatives, nearest first: the likely answer is usually among them. */
const placeChips = computed(() => {
  if (!tree.tree) return [];
  const seen = new Set<string>();
  const out: { label: string; value: string }[] = [];
  for (const full of suggestPlaces(tree.tree, props.person.id, 12)) {
    const label = full.split(",")[0].trim();
    const key = label.toLowerCase();
    if (!label || seen.has(key) || ["россия", "ссср", "российская империя"].includes(key)) continue;
    seen.add(key);
    out.push({ label, value: full });
  }
  return out.slice(0, 5);
});

/** Russian surname forms: Четвериков <-> Четверикова, Ломтев <-> Ломтева, Зарницкий <-> Зарницкая. */
const feminine = (x: string) => (/(ский|цкий)$/.test(x) ? x.replace(/(с|ц)кий$/, "$1кая") : /(ий|ый|ой)$/.test(x) ? x.replace(/(ий|ый|ой)$/, "ая") : /[ая]$/.test(x) ? x : x + "а");
const prefilledSurname = form.surname;
watch(
  () => form.sex,
  (sex) => {
    // only while the surname is still the one we filled in: follow the chosen sex
    if (isEdit.value || !prefilledSurname) return;
    const masc = prefilledSurname; // it was copied from the (male) parent
    if (form.surname !== prefilledSurname && form.surname !== feminine(masc) && form.surname !== masc) return;
    if (sex === "F") form.surname = feminine(masc);
    else if (sex === "M") form.surname = masc;
  },
);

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
const dateErrors = reactive<Record<string, string>>({});

async function save() {
  if (busy.value) return;
  const badDate = Object.values(dateErrors).find(Boolean);
  if (badDate) {
    error.value = `Проверьте дату: ${badDate}`;
    return;
  }
  if (!form.given.trim() && !form.surname.trim()) {
    error.value = "Укажите хотя бы имя или фамилию";
    return;
  }
  if (!auth.isAdmin && !auth.isBranch) {
    if (!form.author.trim() && !auth.actor) {
      error.value = "Напишите, как вас зовут: имя попадёт в историю изменений";
      return;
    }
    if (form.author.trim()) auth.setActor(form.author);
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
    ...(props.mode === "spouse" ? { marriageDate: form.marriageDate, marriagePlace: form.marriagePlace, divorced: form.divorced } : {}),
    ...(props.mode === "child" && tree.spouses(p.id).length ? { withSpouseId: form.withSpouse } : {}),
  };
  try {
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
  <Teleport to="body">
  <Transition name="sheet" appear>
  <div v-if="show" class="sheet-back" @click.self="close">
    <form ref="sheetEl" class="sheet" @submit.prevent="save">
      <div class="sheet-grab" @pointerdown="dragStart" @pointermove="dragMove" @pointerup="dragEnd" @pointercancel="dragEnd"></div>
      <h2>{{ title }}</h2>
      <template v-if="!auth.isAdmin && !auth.isBranch && !auth.actor">
        <p class="sub" style="margin: 0 0 4px">Изменения сохраняются сразу и записываются в историю с вашим именем.</p>
        <label class="label">Ваше имя</label>
        <input v-model="form.author" class="input" autocomplete="name" placeholder="Например: бабушка Галя" />
      </template>
      <p v-if="!isEdit" class="sub" style="margin: 0 0 6px">Для: {{ tree.name(person.id) }}</p>
      <p class="faint" style="margin: 0 0 4px">Достаточно имени или фамилии. Чего не знаете, оставьте пустым.</p>

      <label class="label">Имя (и отчество)</label>
      <input v-model="form.given" class="input" autocomplete="off" />
      <label class="label">Фамилия</label>
      <input v-model="form.surname" class="input" autocomplete="off" />
      <template v-if="form.sex === 'F'">
        <label class="label">Фамилия в браке (необязательно)</label>
        <input v-model="form.marriedName" class="input" autocomplete="off" />
      </template>

      <label class="label">Пол</label>
      <div class="seg">
        <button type="button" :class="{ on: form.sex === 'M' }" @click="form.sex = 'M'">Мужской</button>
        <button type="button" :class="{ on: form.sex === 'F' }" @click="form.sex = 'F'">Женский</button>
      </div>

      <DateField v-model="form.birthDate" label="Дата рождения" @error="(m) => (dateErrors.birth = m)" />
      <label class="label">Место рождения</label>
      <input v-model="form.birthPlace" class="input" autocomplete="off" />
      <div v-if="placeChips.length" class="tag-chips">
        <button v-for="c in placeChips" :key="c.value" type="button" class="chip-btn" @click="form.birthPlace = c.value">{{ c.label }}</button>
      </div>

      <label class="label" style="display: flex; align-items: center; gap: 10px; margin-top: 16px">
        <input v-model="form.deceased" type="checkbox" style="width: 22px; height: 22px" /> {{ diedWord(form.sex) }}
      </label>
      <template v-if="form.deceased">
        <DateField v-model="form.deathDate" label="Дата смерти" @error="(m) => (dateErrors.death = m)" />
        <label class="label">Место смерти</label>
        <input v-model="form.deathPlace" class="input" autocomplete="off" />
        <div v-if="placeChips.length" class="tag-chips">
          <button v-for="c in placeChips" :key="c.value" type="button" class="chip-btn" @click="form.deathPlace = c.value">{{ c.label }}</button>
        </div>
        <label v-if="auth.isAdmin" class="label" style="display: flex; align-items: flex-start; gap: 10px; margin-top: 14px">
          <input v-model="form.hideDeath" type="checkbox" style="width: 22px; height: 22px; flex: none" />
          <span>Скрыть смерть в приложении: без даты, места и напоминаний. Данные остаются в базе.</span>
        </label>
      </template>

      <template v-if="mode === 'child' && tree.spouses(person.id).length">
        <label class="label">От какого брака (второй родитель)</label>
        <select v-model="form.withSpouse" class="select">
          <option v-for="s in tree.spouses(person.id)" :key="s" :value="s">{{ tree.name(s) }}{{ tree.divorced(person.id, s) ? " (в разводе)" : "" }}</option>
          <option value="none">Второй родитель неизвестен</option>
        </select>
      </template>

      <template v-if="mode === 'spouse'">
        <DateField v-model="form.marriageDate" label="Дата свадьбы" @error="(m) => (dateErrors.marriage = m)" />
        <label class="label">Место свадьбы</label>
        <input v-model="form.marriagePlace" class="input" autocomplete="off" />
        <label class="label" style="display: flex; align-items: center; gap: 10px">
          <input v-model="form.divorced" type="checkbox" style="width: 22px; height: 22px" /> Они в разводе
        </label>
      </template>

      <label class="label">Заметки (абзацы разделяйте пустой строкой)</label>
      <textarea v-model="form.notes" class="textarea" />

      <p v-if="error" class="err">{{ error }}</p>
      <div class="sheet-actions">
        <button type="button" class="btn ghost" style="flex: 1" @click="close">Отмена</button>
        <button class="btn" style="flex: 2" :disabled="busy">{{ busy ? "Сохраняем…" : "Сохранить" }}</button>
      </div>
    </form>
  </div>
  </Transition>
  </Teleport>
</template>
