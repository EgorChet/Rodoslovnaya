<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import Avatar from "@/components/Avatar.vue";
import EditSheet from "@/components/EditSheet.vue";
import Icon from "@/components/Icon.vue";
import { useAuth } from "@/stores/auth";
import PersonRow from "@/components/PersonRow.vue";
import { useTree } from "@/stores/tree";

const tree = useTree();
const auth = useAuth();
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

/** Tap on a card: a small sheet asks whether to open the person or look at the tree from them. */
const peek = ref<string | null>(null);
const adding = ref<{ personId: string; mode: "father" | "mother" | "child" | "spouse" } | null>(null);
const toast = ref("");
function say(m: string) {
  toast.value = m;
  setTimeout(() => (toast.value = ""), 2200);
}
function openPerson(id: string) {
  peek.value = null;
  void router.push(`/person/${encodeURIComponent(id)}`);
}
function centre(id: string) {
  peek.value = null;
  go(id);
}
/** The person a slot in row `level` belongs to as a parent: the slot's child in the row below. */
function parentOfSlot(level: number, slot: number): string | undefined {
  return rows.value[level - 1]?.[Math.floor(slot / 2)];
}
function addParent(level: number, slot: number) {
  const pid = parentOfSlot(level, slot);
  if (pid) adding.value = { personId: pid, mode: slot % 2 === 0 ? "father" : "mother" };
}
const near = computed(() => {
  const id = focusId.value;
  if (!id) return [];
  return [
    { title: "Супруг(а)", ids: tree.spouses(id) },
    { title: "Братья и сёстры", ids: tree.siblings(id) },
    { title: "Дети", ids: tree.children(id) },
  ].filter((g) => g.ids.length);
});
const focusPerson = computed(() => tree.person(focusId.value));
function go(id: string) {
  void router.push(`/tree/${encodeURIComponent(id)}`);
}
</script>

<template>
  <main class="page">
    <h1 class="page-title">Древо</h1>

    <div v-if="focusPerson" class="focus-head">
      <Avatar :person="focusPerson" />
      <div class="main">
        <div class="name">{{ tree.name(focusPerson.id) }}</div>
        <div class="meta">Древо построено от этого человека</div>
      </div>
      <button v-if="focusId !== tree.rootId" class="mini-btn" @click="go(tree.rootId!)"><Icon name="user" :size="16" /> Ко мне</button>
    </div>

    <div class="seg" style="margin-bottom: 14px">
      <button :class="{ on: mode === 'up' }" @click="mode = 'up'">Предки</button>
      <button :class="{ on: mode === 'down' }" @click="mode = 'down'">Потомки</button>
    </div>

    <p v-if="!focusId" class="sub">Дерево ещё не загружено.</p>

    <template v-else-if="mode === 'up'">
      <p class="faint" style="margin: 0 4px 10px">Нажмите на карточку: можно открыть человека или построить древо от него. Пунктирные «+» — места, где можно добавить родителя.</p>
      <div class="pedigree">
        <button v-if="rows[0]?.[0]" class="ped-card focus" :class="tree.person(rows[0][0]!)!.sex" @click="peek = rows[0][0]!">
          <div class="n" style="font-size: 15px; font-family: var(--font-name)">{{ tree.name(rows[0][0]!) }}</div>
          <div class="y" style="font-size: 12px">{{ tree.years(rows[0][0]!) }} · {{ tree.relation(rows[0][0]!) }}</div>
        </button>
        <section v-for="g in gens" :key="g.level" class="section" style="margin: 6px 0 0">
          <div class="faint" style="margin: 0 2px 4px">{{ g.label }}</div>
          <div v-for="(chunk, ki) in g.chunks" :key="ki" class="ped-row" style="margin-bottom: 6px" :style="{ gridTemplateColumns: `repeat(${chunk.length}, minmax(0, 1fr))` }">
            <template v-for="(id, ci) in chunk" :key="ci">
              <button v-if="id && tree.person(id)" class="ped-card" :class="tree.person(id)!.sex" style="min-height: 52px" @click="peek = id">
                <Avatar v-if="g.level < 3" :person="tree.person(id)!" small />
                <div v-if="g.level < 4" class="n wrap"><span class="nm">{{ tree.person(id)!.given.split(" ")[0] }}</span><span class="nm">{{ tree.person(id)!.surname }}</span></div>
                <div v-else class="n"><span class="nm">{{ tree.person(id)!.given.charAt(0) }}.</span><span class="nm">{{ tree.person(id)!.surname }}</span></div>
                <div class="y">{{ g.level < 4 ? tree.years(id) : tree.person(id)!.birth?.date?.year ?? "" }}</div>
              </button>
              <button
                v-else-if="!auth.demo && parentOfSlot(g.level, ki * PER_ROW + ci)"
                class="ped-card empty add"
                style="min-height: 52px"
                :aria-label="(ki * PER_ROW + ci) % 2 === 0 ? 'Добавить отца' : 'Добавить мать'"
                @click="addParent(g.level, ki * PER_ROW + ci)"
              >
                <div class="n">+</div>
                <div v-if="g.level < 4" class="y">{{ (ki * PER_ROW + ci) % 2 === 0 ? "отец" : "мать" }}</div>
              </button>
              <div v-else class="ped-card empty" style="min-height: 52px"><div class="n">—</div></div>
            </template>
          </div>
        </section>
      </div>

      <template v-if="near.length || focusPerson">
        <div class="section-title">Рядом с этим человеком</div>
        <div v-for="g in near" :key="g.title" style="margin-bottom: 8px">
          <div class="faint" style="margin: 0 4px 4px">{{ g.title }}</div>
          <div class="tag-chips">
            <button v-for="id in g.ids" :key="id" class="near-chip" @click="peek = id">
              <Avatar v-if="tree.person(id)" :person="tree.person(id)!" small /><span>{{ tree.person(id)!.given.split(" ")[0] }}</span>
            </button>
          </div>
        </div>
        <div v-if="!auth.demo && focusPerson" class="tag-chips" style="margin-top: 4px">
          <button class="chip-btn" @click="adding = { personId: focusPerson.id, mode: 'spouse' }">+ Супруг(а)</button>
          <button class="chip-btn" @click="adding = { personId: focusPerson.id, mode: 'child' }">+ Ребёнок</button>
        </div>
      </template>
    </template>

    <template v-else>
      <p v-if="!descendants.length" class="sub" style="margin: 14px 4px">У этого человека нет потомков в дереве.</p>
      <p v-else class="faint" style="margin: 0 4px 8px">Потомков в древе: {{ descendants.length }}. Вложенность показывает поколения.</p>
      <div v-for="d in descendants" :key="d.id" class="desc" :class="{ nest: d.depth > 0 }" :style="{ marginLeft: `${Math.min(d.depth, 4) * 12}px` }">
        <PersonRow :id="d.id" />
      </div>
      <button v-if="!auth.demo && focusPerson" class="btn block" style="margin-top: 14px" @click="adding = { personId: focusPerson.id, mode: 'child' }"><Icon name="plus" :size="20" />Добавить ребёнка</button>
    </template>

    <Transition name="sheet" appear>
      <div v-if="peek && tree.person(peek)" class="sheet-back" @click.self="peek = null">
        <div class="sheet">
          <div class="sheet-grab"></div>
          <div class="focus-head" style="border: 0; padding: 0; background: none">
            <Avatar :person="tree.person(peek)!" big />
            <div class="main">
              <div class="name" style="font-size: 20px">{{ tree.name(peek) }}</div>
              <div class="meta">{{ tree.years(peek) }}<span v-if="tree.relation(peek)"> · {{ tree.relation(peek) }}</span></div>
            </div>
          </div>
          <button class="btn block" style="margin-top: 14px" @click="openPerson(peek)">Открыть страницу человека</button>
          <button v-if="peek !== focusId" class="btn ghost block" style="margin-top: 8px" @click="centre(peek)"><Icon name="tree" :size="20" />Показать древо от него</button>
          <button class="btn ghost block" style="margin-top: 8px" @click="peek = null">Закрыть</button>
        </div>
      </div>
    </Transition>

    <EditSheet
      v-if="adding && tree.person(adding.personId)"
      :person="tree.person(adding.personId)!"
      :mode="adding.mode"
      @close="adding = null"
      @saved="() => { adding = null; say('Сохранено'); }"
    />
    <div v-if="toast" class="toast">{{ toast }}</div>
  </main>
</template>
