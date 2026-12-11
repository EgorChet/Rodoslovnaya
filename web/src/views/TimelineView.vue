<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import Avatar from "@/components/Avatar.vue";
import Icon from "@/components/Icon.vue";
import { timeline, upcomingDates } from "@core/events";
import { bornWord, dateRu, diedWord } from "@/shared/format";
import { daysText, MONTHS_GEN, plural } from "@/shared/format";
import { useTree } from "@/stores/tree";

const tree = useTree();
const tab = ref<"soon" | "years">("soon");
const kind = ref<"all" | "birth" | "death" | "marriage">("all");

const upcoming = computed(() => (tree.tree ? upcomingDates(tree.tree, new Date(), 365) : []));
const events = computed(() => (tree.tree ? timeline(tree.tree).filter((e) => kind.value === "all" || e.kind === kind.value) : []));

/** Group by decade so a long list stays scannable on a phone. */
const decades = computed(() => {
  const map = new Map<number, typeof events.value>();
  for (const e of events.value) {
    const d = Math.floor(e.year / 10) * 10;
    if (!map.has(d)) map.set(d, []);
    map.get(d)!.push(e);
  }
  return [...map.entries()];
});

const MONTH_NOM = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const months = computed(() => {
  const out: { key: string; title: string; list: typeof upcoming.value }[] = [];
  const nowY = new Date().getFullYear();
  for (const u of upcoming.value) {
    const y = nowY + (u.month - 1 < new Date().getMonth() ? 1 : 0);
    const key = `${y}-${u.month}`;
    let g = out.find((x) => x.key === key);
    if (!g) out.push((g = { key, title: `${MONTH_NOM[u.month - 1]}${y !== nowY ? " " + y : ""}`, list: [] }));
    g.list.push(u);
  }
  return out;
});
const SOON_KIND: Record<string, string> = { birth: "День рождения", "death-anniversary": "Годовщина смерти", marriage: "Годовщина свадьбы" };
function soonLabel(u: (typeof upcoming.value)[number]): string {
  const base = u.kind === "birth" && !u.alive ? "День рождения (в памяти)" : SOON_KIND[u.kind];
  return u.years ? `${base} · ${u.years} ${plural(u.years, "год", "года", "лет")}` : base;
}
const ICON = { birth: "birth", death: "death", marriage: "marriage", "death-anniversary": "death" } as const;
/** First part of a place, without leftovers like "?" that came from old files. */
function placeOf(p?: string): string {
  const t = (p ?? "").split(",")[0].replace(/\?/g, "").trim();
  return t.length > 1 ? t : "";
}
const WORD = { birth: "родился(лась)", death: "умер(ла)", marriage: "свадьба" } as const;
function wordFor(e: { kind: "birth" | "death" | "marriage"; personIds: string[] }): string {
  if (e.kind === "marriage" || e.personIds.length !== 1) return WORD[e.kind];
  const sex = tree.person(e.personIds[0])?.sex;
  return e.kind === "birth" ? bornWord(sex).toLowerCase() : diedWord(sex).toLowerCase();
}
</script>

<template>
  <main class="page narrow">
    <h1 class="page-title">Лента</h1>
    <div class="seg" style="margin-bottom: 14px">
      <button :class="{ on: tab === 'soon' }" @click="tab = 'soon'">Скоро</button>
      <button :class="{ on: tab === 'years' }" @click="tab = 'years'">По годам</button>
    </div>

    <template v-if="tab === 'soon'">
      <p v-if="!upcoming.length" class="sub">В ближайший год памятных дат с точным днём нет.</p>
      <section v-for="m in months" :key="m.key">
        <div class="section-title">{{ m.title }}</div>
        <RouterLink v-for="(u, i) in m.list" :key="i" :to="`/person/${encodeURIComponent(u.personIds[0])}`" class="row">
          <Avatar v-if="tree.person(u.personIds[0])" :person="tree.person(u.personIds[0])!" />
          <div class="main">
            <div class="name">{{ u.personIds.map((id) => tree.name(id)).join(" и ") }}</div>
            <div class="meta">{{ soonLabel(u) }}</div>
            <div class="meta" style="display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-top: 2px">{{ u.day }} {{ MONTHS_GEN[u.month - 1] }}<span class="when" :class="{ hot: u.inDays <= 1 }">{{ daysText(u.inDays) }}</span></div>
          </div>
          <span class="chev"><Icon name="chevron" :size="18" /></span>
        </RouterLink>
      </section>
    </template>

    <template v-else>
      <div class="seg" style="margin-bottom: 8px">
        <button :class="{ on: kind === 'all' }" @click="kind = 'all'">Все</button>
        <button :class="{ on: kind === 'birth' }" @click="kind = 'birth'">Рождения</button>
        <button :class="{ on: kind === 'death' }" @click="kind = 'death'">Смерти</button>
        <button :class="{ on: kind === 'marriage' }" @click="kind = 'marriage'">Свадьбы</button>
      </div>
      <section v-for="[decade, list] in decades" :key="decade">
        <div class="section-title">{{ decade }}-е</div>
        <RouterLink v-for="(e, i) in list" :key="i" :to="`/person/${encodeURIComponent(e.personIds[0])}`" class="row">
          <Avatar v-if="tree.person(e.personIds[0])" :person="tree.person(e.personIds[0])!" />
          <div class="main">
            <div class="name">{{ e.personIds.map((id) => tree.name(id)).join(" и ") }}</div>
            <div class="meta">{{ wordFor(e) }} · {{ dateRu({ text: e.text, year: e.year, month: e.month, day: e.day }) }}<span v-if="placeOf(e.place)">, {{ placeOf(e.place) }}</span></div>
          </div>
          <span class="chev"><Icon name="chevron" :size="18" /></span>
        </RouterLink>
      </section>
    </template>
  </main>
</template>
