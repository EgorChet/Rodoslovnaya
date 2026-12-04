<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Avatar from "@/components/Avatar.vue";
import EditSheet from "@/components/EditSheet.vue";
import Icon from "@/components/Icon.vue";
import ChartView from "@/components/tree/ChartView.vue";
import FamilyCard from "@/components/tree/FamilyCard.vue";
import FullTree from "@/components/tree/FullTree.vue";
import FanView from "@/components/tree/FanView.vue";
import HourglassView from "@/components/tree/HourglassView.vue";
import TreeList from "@/components/tree/TreeList.vue";
import { useTree } from "@/stores/tree";

/** The tree screen: one person in focus, five ways to look at the family. The choice is remembered on this device. */
const tree = useTree();
const route = useRoute();
const router = useRouter();

const VIEWS = [
  { id: "card", label: "Карточка" },
  { id: "chart", label: "Схема" },
  { id: "fan", label: "Веер" },
  { id: "hourglass", label: "Часы" },
  { id: "list", label: "Список" },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];
const KEY = "rodoslovnaya.treeview";
function readView(): ViewId {
  try {
    const v = localStorage.getItem(KEY);
    if (VIEWS.some((x) => x.id === v)) return v as ViewId;
  } catch {
    /* ignore */
  }
  return "card";
}
const view = ref<ViewId>(readView());
watch(view, (v) => {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* ignore */
  }
});

const focusId = computed(() => {
  const id = decodeURIComponent(String(route.params.id ?? ""));
  return tree.person(id) ? id : tree.rootId;
});
const focusPerson = computed(() => tree.person(focusId.value));
const go = (id: string) => void router.push(`/tree/${encodeURIComponent(id)}`);
function openPerson(id: string) {
  peek.value = null;
  void router.push(`/person/${encodeURIComponent(id)}`);
}

/** Views that cannot show everything open a small sheet on tap: open the person, or look from them. */
const full = ref(false);
const peek = ref<string | null>(null);
const adding = ref<{ personId: string; mode: "father" | "mother" | "child" | "spouse" } | null>(null);
const toast = ref("");
function say(m: string) {
  toast.value = m;
  setTimeout(() => (toast.value = ""), 2200);
}
function centre(id: string) {
  peek.value = null;
  go(id);
}
function add(personId: string, mode: "father" | "mother" | "child" | "spouse") {
  adding.value = { personId, mode };
}
</script>

<template>
  <main class="page" :class="{ 'tree-wide': view === 'chart' || view === 'fan' }">
    <h1 class="page-title">Древо</h1>

    <div v-if="focusPerson" class="focus-head">
      <Avatar :person="focusPerson" />
      <div class="main">
        <div class="name">{{ tree.name(focusPerson.id) }}</div>
        <div class="meta">Древо построено от этого человека</div>
      </div>
      <button v-if="focusId !== tree.rootId" class="mini-btn" @click="go(tree.rootId!)"><Icon name="user" :size="16" /> Ко мне</button>
    </div>

    <div class="seg views" role="tablist" aria-label="Вид древа">
      <button v-for="v in VIEWS" :key="v.id" role="tab" :class="{ on: view === v.id }" :aria-selected="view === v.id" @click="view = v.id">{{ v.label }}</button>
    </div>

    <button v-if="focusId" class="btn ghost block" style="margin-bottom: 14px" @click="full = true"><Icon name="expand" :size="20" />Всё древо на весь экран</button>

    <p v-if="!focusId" class="sub">Дерево ещё не загружено.</p>
    <template v-else>
      <FamilyCard v-if="view === 'card'" :key="'c' + focusId" :focus-id="focusId" @centre="go" @open="openPerson" @add="add" />
      <ChartView v-else-if="view === 'chart'" :focus-id="focusId" @pick="(id) => (peek = id)" @add="add" />
      <FanView v-else-if="view === 'fan'" :focus-id="focusId" @pick="(id) => (peek = id)" @add="add" />
      <HourglassView v-else-if="view === 'hourglass'" :focus-id="focusId" @centre="go" @open="openPerson" @add="add" />
      <TreeList v-else :focus-id="focusId" @pick="(id) => (peek = id)" @add="add" />
    </template>

    <FullTree v-if="full && focusId" :focus-id="focusId" @close="full = false" @open="(id) => ((full = false), openPerson(id))" @centre="(id) => ((full = false), go(id))" />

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
