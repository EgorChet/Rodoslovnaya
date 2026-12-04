<script setup lang="ts">
import { computed, ref } from "vue";
import Avatar from "@/components/Avatar.vue";
import Icon from "@/components/Icon.vue";
import PersonRow from "@/components/PersonRow.vue";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/** The list view: ancestors as rows of cards by generation, descendants as an indented list. */
const props = defineProps<{ focusId: string }>();
const emit = defineEmits<{ pick: [string]; add: [string, "father" | "mother" | "child" | "spouse"] }>();
const tree = useTree();
const auth = useAuth();
const mode = ref<"up" | "down">("up");
const GEN = 4;
const PER_ROW = typeof window !== "undefined" && window.matchMedia("(min-width: 960px)").matches ? 8 : 4;

/** Pedigree rows: row 0 is the focus person, row n has 2^n slots (father side first). */
const rows = computed(() => {
  const out: (string | undefined)[][] = [];
  let cur: (string | undefined)[] = [props.focusId];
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
const gens = computed(() =>
  rows.value.slice(1).map((slots, i) => {
    const chunks: (string | undefined)[][] = [];
    for (let k = 0; k < slots.length; k += PER_ROW) chunks.push(slots.slice(k, k + PER_ROW));
    return { label: GEN_LABELS[i + 1], level: i + 1, chunks };
  }),
);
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
  walk(props.focusId, 0);
  return out;
});
const parentOfSlot = (level: number, slot: number) => rows.value[level - 1]?.[Math.floor(slot / 2)];
function addParent(level: number, slot: number) {
  const pid = parentOfSlot(level, slot);
  if (pid) emit("add", pid, slot % 2 === 0 ? "father" : "mother");
}
const near = computed(() =>
  [
    { title: "Супруг(а)", ids: tree.spouses(props.focusId) },
    { title: "Братья и сёстры", ids: tree.siblings(props.focusId) },
    { title: "Дети", ids: tree.children(props.focusId) },
  ].filter((g) => g.ids.length),
);
</script>

<template>
  <div>
    <div class="seg" style="margin-bottom: 14px">
      <button :class="{ on: mode === 'up' }" @click="mode = 'up'">Предки</button>
      <button :class="{ on: mode === 'down' }" @click="mode = 'down'">Потомки</button>
    </div>

    <template v-if="mode === 'up'">
      <p class="faint" style="margin: 0 4px 10px">Нажмите на карточку: можно открыть человека или построить древо от него. Пунктирные «+» — места, где можно добавить родителя.</p>
      <div class="pedigree">
        <button v-if="rows[0]?.[0]" class="ped-card focus" :class="tree.person(rows[0][0]!)!.sex" @click="emit('pick', rows[0][0]!)">
          <div class="n" style="font-size: 15px; font-family: var(--font-name)">{{ tree.name(rows[0][0]!) }}</div>
          <div class="y" style="font-size: 12px">{{ tree.years(rows[0][0]!) }} · {{ tree.relation(rows[0][0]!) }}</div>
        </button>
        <section v-for="g in gens" :key="g.level" class="section" style="margin: 6px 0 0">
          <div class="faint" style="margin: 0 2px 4px">{{ g.label }}</div>
          <div v-for="(chunk, ki) in g.chunks" :key="ki" class="ped-row" style="margin-bottom: 6px" :style="{ gridTemplateColumns: `repeat(${chunk.length}, minmax(0, 1fr))` }">
            <template v-for="(id, ci) in chunk" :key="ci">
              <button v-if="id && tree.person(id)" class="ped-card" :class="tree.person(id)!.sex" style="min-height: 52px" @click="emit('pick', id)">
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

      <div class="section-title">Рядом с этим человеком</div>
      <div v-for="g in near" :key="g.title" style="margin-bottom: 8px">
        <div class="faint" style="margin: 0 4px 4px">{{ g.title }}</div>
        <div class="tag-chips">
          <button v-for="id in g.ids" :key="id" class="near-chip" @click="emit('pick', id)">
            <Avatar v-if="tree.person(id)" :person="tree.person(id)!" small /><span>{{ tree.person(id)!.given.split(" ")[0] }}</span>
          </button>
        </div>
      </div>
      <div v-if="!auth.demo" class="tag-chips" style="margin-top: 4px">
        <button class="chip-btn" @click="emit('add', focusId, 'spouse')">+ Супруг(а)</button>
        <button class="chip-btn" @click="emit('add', focusId, 'child')">+ Ребёнок</button>
      </div>
    </template>

    <template v-else>
      <p v-if="!descendants.length" class="sub" style="margin: 14px 4px">У этого человека нет потомков в дереве.</p>
      <p v-else class="faint" style="margin: 0 4px 8px">Потомков в древе: {{ descendants.length }}. Вложенность показывает поколения.</p>
      <div v-for="d in descendants" :key="d.id" class="desc" :class="{ nest: d.depth > 0 }" :style="{ marginLeft: `${Math.min(d.depth, 4) * 12}px` }">
        <PersonRow :id="d.id" />
      </div>
      <button v-if="!auth.demo" class="btn block" style="margin-top: 14px" @click="emit('add', focusId, 'child')"><Icon name="plus" :size="20" />Добавить ребёнка</button>
    </template>
  </div>
</template>
