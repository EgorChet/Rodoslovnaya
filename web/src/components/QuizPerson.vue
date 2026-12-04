<script setup lang="ts">
import { computed, ref } from "vue";
import type { PersonPatch } from "@core/edit";
import { diffTrees } from "@core/history";
import { suggestPlaces, type Question } from "@core/quiz";
import Avatar from "@/components/Avatar.vue";
import DateField from "@/components/DateField.vue";
import { bornWord, diedWord, gw } from "@/shared/format";
import { placeChips } from "@/shared/places";
import { useTree } from "@/stores/tree";

/**
 * One screen for one person: every open question about them at once (born, where, alive, parents' names).
 * Fill what you know, leave the rest empty: whatever stays empty counts as "don't know".
 */
const props = defineProps<{ personId: string; questions: Question[] }>();
const emit = defineEmits<{
  saved: [{ change: { before: Record<string, unknown>; after: Record<string, unknown> } | null; filled: number; skipKeys: string[] }];
  skipAll: [string[]];
}>();
const tree = useTree();
const person = computed(() => tree.person(props.personId)!);
const types = computed(() => new Set(props.questions.map((q) => q.type)));
const keyOf = (t: string) => props.questions.find((q) => q.type === t)?.key;

const birth = ref("");
const birthErr = ref("");
const place = ref("");
const alive = ref<"" | "yes" | "no">("");
const death = ref("");
const deathErr = ref("");
const fGiven = ref("");
const fSurname = ref(person.value && person.value.sex !== "F" ? person.value.surname : person.value?.surname.replace(/(ая|а)$/, "") ?? "");
const mGiven = ref("");
const mSurname = ref("");
const busy = ref(false);
const error = ref("");

const showDeath = computed(() => types.value.has("death") || alive.value === "no");
const chips = computed(() => placeChips(tree.tree, props.personId, 6));
const born = computed(() => bornWord(person.value.sex).toLowerCase());
const died = computed(() => diedWord(person.value.sex).toLowerCase());

const birthFilled = computed(() => types.value.has("birth") && Boolean(birth.value) && !birthErr.value);
const placeFilled = computed(() => types.value.has("place") && place.value.trim().length > 1);
const deathFilled = computed(() => showDeath.value && Boolean(death.value) && !deathErr.value);
const fatherFilled = computed(() => types.value.has("father") && fGiven.value.trim().length > 1);
const motherFilled = computed(() => types.value.has("mother") && mGiven.value.trim().length > 1);
const aliveAnswered = computed(() => types.value.has("alive") && alive.value !== "");
const filledCount = computed(() => [birthFilled.value, placeFilled.value, deathFilled.value, fatherFilled.value, motherFilled.value, aliveAnswered.value].filter(Boolean).length);
const blocked = computed(() => (Boolean(birth.value) && Boolean(birthErr.value)) || (Boolean(death.value) && Boolean(deathErr.value)));
const canSave = computed(() => filledCount.value > 0 && !blocked.value && !busy.value);

/** A reminder of what is known around the question, so a year can be worked out. */
const yr = (id?: string) => tree.person(id ?? "")?.birth?.date?.year;
const hintBirth = computed(() => {
  const [f, m] = tree.fatherMother(props.personId);
  const parts: string[] = [];
  if (yr(f)) parts.push(`отец родился в ${yr(f)}`);
  if (yr(m)) parts.push(`мать в ${yr(m)}`);
  for (const s of tree.siblings(props.personId).filter((x) => yr(x)).slice(0, 2)) parts.push(`${tree.person(s)!.given.split(" ")[0]} (брат или сестра) в ${yr(s)}`);
  const kid = tree.children(props.personId).map(yr).filter(Boolean).sort()[0];
  if (kid) parts.push(`старший ребёнок в ${kid}`);
  return parts.length ? `Для ориентира: ${parts.join(", ")}.` : "";
});
const hintDeath = computed(() => {
  const parts: string[] = [];
  if (yr(props.personId)) parts.push(`${born.value} в ${yr(props.personId)}`);
  const kid = tree.children(props.personId).map(yr).filter(Boolean).sort().pop();
  if (kid) parts.push(`младший ребёнок родился в ${kid}`);
  return parts.length ? `Для ориентира: ${parts.join(", ")}.` : "";
});

async function save() {
  if (!canSave.value) return;
  busy.value = true;
  error.value = "";
  const before = tree.snapshot();
  try {
    const patch: PersonPatch = {};
    if (birthFilled.value) patch.birthDate = birth.value;
    if (placeFilled.value) patch.birthPlace = place.value.trim();
    if (alive.value === "no") patch.deceased = true;
    if (deathFilled.value) {
      patch.deathDate = death.value;
      patch.deceased = true;
    }
    if (Object.keys(patch).length) await tree.patch(props.personId, patch);
    if (fatherFilled.value) await tree.addRelative(props.personId, "father", { given: fGiven.value.trim(), surname: fSurname.value.trim() });
    if (motherFilled.value) await tree.addRelative(props.personId, "mother", { given: mGiven.value.trim(), surname: mSurname.value.trim() });

    // whatever was left empty is "don't know": it is not asked again on this device
    const skipKeys: string[] = [];
    for (const q of props.questions) {
      const t = q.type;
      const done = (t === "birth" && birthFilled.value) || (t === "place" && placeFilled.value) || (t === "death" && deathFilled.value) || (t === "father" && fatherFilled.value) || (t === "mother" && motherFilled.value) || (t === "alive" && alive.value === "no");
      if (!done) skipKeys.push(q.key);
    }
    if (alive.value === "no" && !types.value.has("death") && !deathFilled.value) skipKeys.push(`death:${props.personId}`);
    const change = before && tree.tree ? diffTrees(before, tree.tree) : null;
    emit("saved", { change, filled: filledCount.value, skipKeys });
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось сохранить. Попробуйте ещё раз.";
  } finally {
    busy.value = false;
  }
}
const aliveWord = computed(() => gw(person.value.sex, "Жив", "Жива", "Жив(а)"));
// suggestPlaces is used through placeChips; keep the import used for clarity of the data source
void suggestPlaces;
</script>

<template>
  <div class="qp">
    <div class="qp-who">
      <Avatar :person="person" big />
      <div class="main">
        <div class="name">{{ tree.name(personId) }}</div>
        <div class="meta">{{ tree.relation(personId) || "Родственник" }}<span v-if="tree.years(personId)"> · {{ tree.years(personId) }}</span></div>
      </div>
    </div>
    <p class="qp-lead">Заполните то, что знаете. Что не знаете, оставьте пустым: это нормально.</p>

    <section v-if="types.has('birth')" class="qp-f">
      <h3>Когда {{ born }}?</h3>
      <DateField v-model="birth" label="Дата" @error="(m) => (birthErr = m)" />
      <p v-if="hintBirth" class="qp-hint">{{ hintBirth }}</p>
    </section>

    <section v-if="types.has('place')" class="qp-f">
      <h3>Где {{ born }}?</h3>
      <input v-model="place" class="input" maxlength="120" autocomplete="off" placeholder="Город, село" />
      <div v-if="chips.length" class="tag-chips">
        <button v-for="c in chips" :key="c.value" type="button" class="chip-btn" @click="place = c.value">{{ c.label }}</button>
      </div>
    </section>

    <section v-if="types.has('alive')" class="qp-f">
      <h3>{{ aliveWord }} ли сейчас?</h3>
      <div class="seg">
        <button type="button" :class="{ on: alive === 'yes' }" @click="alive = alive === 'yes' ? '' : 'yes'">{{ gw(person.sex, "Да, жив", "Да, жива", "Да, жив(а)") }}</button>
        <button type="button" :class="{ on: alive === 'no' }" @click="alive = alive === 'no' ? '' : 'no'">{{ gw(person.sex, "Нет, умер", "Нет, умерла", "Нет, умер(ла)") }}</button>
      </div>
    </section>

    <section v-if="showDeath" class="qp-f">
      <h3>Когда {{ died }}?</h3>
      <DateField v-model="death" label="Дата" @error="(m) => (deathErr = m)" />
      <p v-if="hintDeath" class="qp-hint">{{ hintDeath }}</p>
    </section>

    <section v-if="types.has('father')" class="qp-f">
      <h3>Как зовут отца?</h3>
      <input v-model="fGiven" class="input" maxlength="80" autocomplete="off" placeholder="Имя и отчество, например: Иван Петрович" />
      <input v-model="fSurname" class="input" maxlength="80" autocomplete="off" placeholder="Фамилия" />
    </section>

    <section v-if="types.has('mother')" class="qp-f">
      <h3>Как зовут мать?</h3>
      <input v-model="mGiven" class="input" maxlength="80" autocomplete="off" placeholder="Имя и отчество, например: Мария Ивановна" />
      <input v-model="mSurname" class="input" maxlength="80" autocomplete="off" placeholder="Фамилия" />
    </section>

    <p v-if="error" class="err">{{ error }}</p>

    <div class="qp-actions">
      <button class="btn block" :disabled="!canSave" @click="save">{{ busy ? "Сохраняем…" : filledCount > 1 ? `Сохранить (${filledCount}) и дальше` : "Сохранить и дальше" }}</button>
      <button class="btn ghost block" style="margin-top: 8px" :disabled="busy" @click="emit('skipAll', questions.map((q) => q.key))">Про этого человека не знаю, дальше</button>
    </div>
  </div>
</template>

<style scoped>
.qp-who { display: flex; align-items: center; gap: 12px; }
.qp-who .name { font-weight: 600; font-size: 18px; }
.qp-who .meta { font-size: 13px; color: var(--text-muted); }
.qp-lead { margin: 10px 0 4px; color: var(--text-muted); font-size: 15px; line-height: 1.4; }
.qp-f { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--border); }
.qp-f h3 { margin: 0 0 8px; font-family: var(--font-name); font-size: 19px; line-height: 1.3; font-weight: 600; }
.qp-hint { margin: 8px 0 0; padding: 8px 10px; border-radius: 10px; background: var(--surface-alt); color: var(--text-muted); font-size: 14px; line-height: 1.4; }
.qp-actions { position: sticky; bottom: calc(var(--tab-h) + var(--safe-b)); margin: 16px -16px -16px; padding: 12px 16px 14px; background: var(--surface); border-top: 1px solid var(--border); border-radius: 0 0 16px 16px; z-index: 2; }
</style>
