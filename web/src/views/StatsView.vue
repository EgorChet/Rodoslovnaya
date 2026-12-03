<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { ancestorDepth } from "@core/events";
import Icon from "@/components/Icon.vue";
import PersonRow from "@/components/PersonRow.vue";
import { plural } from "@/shared/format";
import { useTree } from "@/stores/tree";

const tree = useTree();
const router = useRouter();

const people = computed(() => Object.values(tree.tree?.persons ?? {}));
const top = (items: string[], n = 6) => {
  const m = new Map<string, number>();
  for (const s of items) if (s) m.set(s, (m.get(s) ?? 0) + 1);
  return [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, n);
};
const surnames = computed(() => top(people.value.map((p) => p.surname.replace(/(а|ая)$/, "").trim())));
const GENERIC = ["россия", "ссср", "российская империя", "беларусь", "украина"];
const places = computed(() => top(people.value.map((p) => (p.birth?.place ?? "").split(",")[0].replace(/\?/g, "").trim()).filter((x) => x.length > 1 && !GENERIC.includes(x.toLowerCase()))));
const withBirth = computed(() => people.value.filter((p) => p.birth?.date?.year));
const earliest = computed(() => [...withBirth.value].sort((a, b) => a.birth!.date!.year! - b.birth!.date!.year!).slice(0, 3));
const longest = computed(() =>
  people.value
    .filter((p) => p.birth?.date?.year && p.death?.date?.year)
    .map((p) => ({ p, age: p.death!.date!.year! - p.birth!.date!.year! }))
    .filter((x) => x.age > 0 && x.age < 115)
    .sort((a, b) => b.age - a.age)
    .slice(0, 3),
);
const depth = computed(() => (tree.tree && tree.rootId ? ancestorDepth(tree.tree, tree.rootId) : 0));
const noBirth = computed(() => people.value.filter((p) => !p.birth?.date).length);
</script>

<template>
  <main class="page narrow">
    <button class="link-back" @click="router.back()"><Icon name="back" :size="20" />Назад</button>
    <h1 class="page-title">Древо в цифрах</h1>
    <div class="stat-grid">
      <div class="card"><div class="stat-n">{{ people.length }}</div><div class="faint">{{ plural(people.length, "человек", "человека", "человек") }}</div></div>
      <div class="card"><div class="stat-n">{{ depth }}</div><div class="faint">{{ plural(depth, "поколение", "поколения", "поколений") }} предков</div></div>
      <div class="card"><div class="stat-n">{{ withBirth.length }}</div><div class="faint">с годом рождения</div></div>
      <div class="card"><div class="stat-n">{{ noBirth }}</div><div class="faint">без даты рождения</div></div>
    </div>

    <div class="section-title">Самые старые записи</div>
    <PersonRow v-for="p in earliest" :id="p.id" :key="p.id" />

    <template v-if="longest.length">
      <div class="section-title">Дольше всех жили</div>
      <PersonRow v-for="x in longest" :id="x.p.id" :key="x.p.id" :extra="`${x.age} ${plural(x.age, 'год', 'года', 'лет')}`" />
    </template>

    <div class="section-title">Частые фамилии</div>
    <div class="card"><div v-for="[s, n] in surnames" :key="s" class="stat-row"><i :style="{ width: (n / surnames[0][1]) * 100 + '%' }"></i><span>{{ s }}</span><span class="faint">{{ n }}</span></div></div>

    <div class="section-title">Где рождались</div>
    <div class="card"><div v-for="[s, n] in places" :key="s" class="stat-row"><i :style="{ width: (n / places[0][1]) * 100 + '%' }"></i><span>{{ s }}</span><span class="faint">{{ n }}</span></div></div>
  </main>
</template>
