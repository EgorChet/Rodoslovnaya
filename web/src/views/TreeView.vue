<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import Avatar from "@/components/Avatar.vue";
import PersonRow from "@/components/PersonRow.vue";
import { useTree } from "@/stores/tree";

const tree = useTree();
const route = useRoute();
const router = useRouter();
const mode = ref<"up" | "down">("up");
const GEN = 4;
const PER_ROW = typeof window !== "undefined" && window.matchMedia("(min-width: 960px)").matches ? 8 : 4;

const focusId = computed(() => {
  const id = decodeURIComponent(String(route.params.id ?? ""));
  return tree.person(id) ? id : tree.rootId;
});

/** Pedigree rows: row 0 is the focus person, row n has 2^n slots (father side first). */
const rows = computed(() => {
  const out: (string | undefined)[][] = [];
  if (!focusId.value) return out;
  let cur: (string | undefined)[] = [focusId.value];
  out.push(cur);
  for (let i = 1; i <= GEN; i++) {
    const next: (string | undefined)[] = [];
    for (const id of cur) {
      const [f, m] = id ? tree.fatherMother(id) : [undefined, undefined];
      next.push(f, m);
    }
    out.push(next);
    cur = next;
  }
  return out;
});

const GEN_LABELS = ["", "Родители", "Бабушки и дедушки", "Прадеды и прабабушки", "Прапрадеды"];

/** Rows of at most 4 cards, so a card stays at least ~65px wide even on a 320px screen. */
const gens = computed(() =>
  rows.value.slice(1).map((slots, i) => {
    const chunks: (string | undefined)[][] = [];
    for (let k = 0; k < slots.length; k += PER_ROW) chunks.push(slots.slice(k, k + PER_ROW));
    return { label: GEN_LABELS[i + 1], level: i + 1, chunks };
  }),
);

/** Descendants as an indented list, up to 5 generations. */
const descendants = computed(() => {
  const out: { id: string; depth: number }[] = [];
  const seen = new Set<string>();
  const walk = (id: string, depth: number) => {
    if (depth > 5) return;
    for (const c of tree.children(id)) {
      if (seen.has(c)) continue;
      seen.add(c);
      out.push({ id: c, depth });
      walk(c, depth + 1);
    }
  };
  if (focusId.value) walk(focusId.value, 0);
  return out;
});

function go(id: string) {
  void router.push(`/tree/${encodeURIComponent(id)}`);
}
</script>

<template>
  <main class="page">
    <h1 class="page-title">Древо</h1>
    <div class="seg" style="margin-bottom: 14px">
      <button :class="{ on: mode === 'up' }" @click="mode = 'up'">Предки</button>
      <button :class="{ on: mode === 'down' }" @click="mode = 'down'">Потомки</button>
    </div>

    <p v-if="!focusId" class="sub">Дерево ещё не загружено.</p>

    <template v-else-if="mode === 'up'">
      <p class="faint" style="margin: 0 4px 10px">Нажмите на карточку, чтобы сделать её центром. Слева отец, справа мать.</p>
      <div class="pedigree">
        <button v-if="rows[0]?.[0]" class="ped-card focus" :class="tree.person(rows[0][0]!)!.sex" @click="$router.push(`/person/${encodeURIComponent(rows[0][0]!)}`)">
          <div class="n" style="font-size: 15px; font-family: var(--font-name)">{{ tree.name(rows[0][0]!) }}</div>
          <div class="y" style="font-size: 12px">{{ tree.years(rows[0][0]!) }} · {{ tree.relation(rows[0][0]!) }}</div>
        </button>
        <section v-for="g in gens" :key="g.level" class="section" style="margin: 6px 0 0">
          <div class="faint" style="margin: 0 2px 4px">{{ g.label }}</div>
          <div v-for="(chunk, ki) in g.chunks" :key="ki" class="ped-row" style="margin-bottom: 6px" :style="{ gridTemplateColumns: `repeat(${chunk.length}, minmax(0, 1fr))` }">
            <template v-for="(id, ci) in chunk" :key="ci">
              <button v-if="id && tree.person(id)" class="ped-card" :class="tree.person(id)!.sex" style="min-height: 52px" @click="go(id)">
                <Avatar v-if="g.level < 3" :person="tree.person(id)!" small />
                <div v-if="g.level < 4" class="n wrap"><span class="nm">{{ tree.person(id)!.given.split(" ")[0] }}</span><span class="nm">{{ tree.person(id)!.surname }}</span></div>
                <div v-else class="n"><span class="nm">{{ tree.person(id)!.given.charAt(0) }}.</span><span class="nm">{{ tree.person(id)!.surname }}</span></div>
                <div class="y">{{ g.level < 4 ? tree.years(id) : tree.person(id)!.birth?.date?.year ?? "" }}</div>
              </button>
              <div v-else class="ped-card empty" style="min-height: 52px"><div class="n">—</div></div>
            </template>
          </div>
        </section>
      </div>
      <p class="faint" style="margin: 12px 4px">В дальних рядах — инициал, фамилия и год. Нажмите на карточку, чтобы открыть человека.</p>
      <PersonRow v-if="focusId" :id="focusId" relation style="margin-top: 8px" />
    </template>

    <template v-else>
      <PersonRow v-if="focusId" :id="focusId" relation />
      <p v-if="!descendants.length" class="sub" style="margin: 14px 4px">У этого человека нет потомков в дереве.</p>
      <div v-for="d in descendants" :key="d.id" :style="{ paddingLeft: `${Math.min(d.depth, 4) * 14}px` }" style="margin-top: 8px">
        <PersonRow :id="d.id" />
      </div>
    </template>
  </main>
</template>
