<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { parseDate } from "@core/gedcom";
import { dateRu } from "@/shared/format";

/**
 * A date the family can fill in without knowing any format: precision, day, month, year.
 * It hands the form a GEDCOM string ("ABT 5 MAR 1888") only when the date is valid.
 */
const props = defineProps<{ modelValue: string; label: string }>();
const emit = defineEmits<{ "update:modelValue": [string]; error: [string] }>();

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MONTHS_RU = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];

const initial = parseDate(props.modelValue || "");
/** An old record that does not fit the fields (for example "BET 1916 AND 1917"): shown as it is until replaced. */
const legacy = ref(Boolean(props.modelValue) && (initial.year === undefined || initial.qualifier === "between"));

const q = ref<"" | "ABT" | "BEF" | "AFT">(initial.qualifier === "about" ? "ABT" : initial.qualifier === "before" ? "BEF" : initial.qualifier === "after" ? "AFT" : "");
const day = ref(legacy.value || !initial.day ? "" : String(initial.day));
const month = ref(legacy.value || !initial.month ? "" : String(initial.month));
const year = ref(legacy.value || initial.year === undefined ? "" : String(initial.year));

const thisYear = new Date().getFullYear();
const problem = computed(() => {
  if (legacy.value) return "";
  const y = year.value.trim();
  if (!y && !day.value && !month.value) return "";
  if (!y) return "Укажите год";
  if (!/^\d{3,4}$/.test(y) || Number(y) < 1000 || Number(y) > thisYear) return `Год от 1000 до ${thisYear}`;
  if (day.value && !month.value) return "Выберите месяц";
  if (day.value) {
    const d = Number(day.value);
    const last = new Date(Number(y), Number(month.value), 0).getDate();
    if (!Number.isInteger(d) || d < 1 || d > last) return `В этом месяце дней: ${last}`;
  }
  return "";
});

const value = computed(() => {
  if (legacy.value) return props.modelValue;
  if (problem.value || !year.value.trim()) return "";
  const parts = [q.value, day.value ? String(Number(day.value)) : "", month.value ? MONTHS[Number(month.value) - 1] : "", String(Number(year.value))].filter(Boolean);
  return parts.join(" ");
});

watch(
  [value, problem],
  () => {
    emit("update:modelValue", value.value);
    emit("error", problem.value);
  },
  { immediate: true },
);

const preview = computed(() => (value.value && !problem.value ? dateRu(parseDate(value.value)) : ""));
function clearLegacy() {
  legacy.value = false;
}
function digits(e: Event, field: "day" | "year", max: number) {
  const el = e.target as HTMLInputElement;
  el.value = el.value.replace(/\D/g, "").slice(0, max);
  if (field === "day") day.value = el.value;
  else year.value = el.value;
}
</script>

<template>
  <div>
    <label class="label">{{ label }}</label>
    <div v-if="legacy" class="card" style="padding: 10px 12px">
      <div class="faint">Старая запись: {{ modelValue }}</div>
      <button type="button" class="link-back" style="min-height: 40px" @click="clearLegacy">Ввести заново</button>
    </div>
    <template v-else>
      <div class="date-grid">
        <select v-model="q" class="select" aria-label="Точность">
          <option value="">Точная дата</option>
          <option value="ABT">Примерно (около)</option>
          <option value="BEF">Не позже (до)</option>
          <option value="AFT">Не раньше (после)</option>
        </select>
        <input class="input" inputmode="numeric" placeholder="день" :value="day" aria-label="День" @input="digits($event, 'day', 2)" />
        <select v-model="month" class="select" aria-label="Месяц">
          <option value="">месяц</option>
          <option v-for="(m, i) in MONTHS_RU" :key="m" :value="String(i + 1)">{{ m }}</option>
        </select>
        <input class="input" inputmode="numeric" placeholder="год" :value="year" aria-label="Год" @input="digits($event, 'year', 4)" />
      </div>
      <div v-if="problem" class="err" style="margin-top: 4px">{{ problem }}</div>
      <div v-else-if="preview" class="faint" style="margin: 4px 2px">{{ preview }}</div>
      <div v-else class="faint" style="margin: 4px 2px">Достаточно одного года</div>
    </template>
  </div>
</template>

<style scoped>
.date-grid { display: grid; grid-template-columns: 0.8fr 1.7fr 1fr; gap: 6px; }
.date-grid > .select:first-child { grid-column: 1 / -1; }
.date-grid .input, .date-grid .select { padding: 0 8px; min-width: 0; }
</style>
