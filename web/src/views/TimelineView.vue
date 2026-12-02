<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import Icon from "@/components/Icon.vue";
import { timeline, upcomingDates } from "@core/events";
import { dateRu } from "@/shared/format";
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

const ICON = { birth: "birth", death: "death", marriage: "marriage", "death-anniversary": "death" } as const;
const WORD = { birth: "родился(лась)", death: "умер(ла)", marriage: "свадьба" } as const;
</script>

<template>
  <main class="page">
    <h1 class="page-title">Лента</h1>
    <div class="seg" style="margin-bottom: 14px">
      <button :class="{ on: tab === 'soon' }" @click="tab = 'soon'">Скоро</button>
      <button :class="{ on: tab === 'years' }" @click="tab = 'years'">По годам</button>
    </div>

    <template v-if="tab === 'soon'">
      <p v-if="!upcoming.length" class="sub">В ближайший год памятных дат с точным днём нет.</p>
      <RouterLink v-for="(u, i) in upcoming" :key="i" :to="`/person/${encodeURIComponent(u.personIds[0])}`" class="row">
        <div class="avatar"><Icon :name="ICON[u.kind]" :size="22" /></div>
        <div class="main">
          <div class="name">{{ u.personIds.map((id) => tree.name(id)).join(" и ") }}</div>
          <div class="meta">{{ u.day }} {{ MONTHS_GEN[u.month - 1] }} · {{ daysText(u.inDays) }}<span v-if="u.years"> · {{ u.years }} {{ plural(u.years, "год", "года", "лет") }}</span></div>
        </div>
        <span class="chev"><Icon name="chevron" :size="18" /></span>
      </RouterLink>
    </template>

    <template v-else>
      <div class="seg" style="margin-bottom: 8px">
        <button :class="{ on: kind === 'all' }" @click="kind = 'all'">Все</button>
        <button :class="{ on: kind === 'birth' }" @click="kind = 'birth'">Рожд.</button>
        <button :class="{ on: kind === 'death' }" @click="kind = 'death'">Смерти</button>
        <button :class="{ on: kind === 'marriage' }" @click="kind = 'marriage'">Браки</button>
      </div>
      <section v-for="[decade, list] in decades" :key="decade">
        <div class="section-title">{{ decade }}-е</div>
        <RouterLink v-for="(e, i) in list" :key="i" :to="`/person/${encodeURIComponent(e.personIds[0])}`" class="row">
          <div class="avatar"><Icon :name="ICON[e.kind]" :size="22" /></div>
          <div class="main">
            <div class="name">{{ e.personIds.map((id) => tree.name(id)).join(" и ") }}</div>
            <div class="meta">{{ WORD[e.kind] }} · {{ dateRu({ text: e.text, year: e.year, month: e.month, day: e.day }) }}<span v-if="e.place">, {{ e.place.split(",")[0] }}</span></div>
          </div>
          <span class="chev"><Icon name="chevron" :size="18" /></span>
        </RouterLink>
      </section>
    </template>
  </main>
</template>
