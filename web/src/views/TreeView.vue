<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Avatar from "@/components/Avatar.vue";
import EditSheet from "@/components/EditSheet.vue";
import Icon from "@/components/Icon.vue";
import FanView from "@/components/tree/FanView.vue";
import DesktopTree from "@/components/tree/DesktopTree.vue";
import HourglassView from "@/components/tree/HourglassView.vue";
import { useTree } from "@/stores/tree";

/** The tree screen: one person in focus, two ways to look at the family (hourglass and fan). The choice is remembered on this device. */
const tree = useTree();
const route = useRoute();
const router = useRouter();

const VIEWS = [
  { id: "hourglass", label: "Часы" },
  { id: "fan", label: "Веер" },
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
  return "hourglass";
}
const view = ref<ViewId>(readView());
/** On a big screen the phone views (hourglass, fan) give way to one wide chart. */
const mq = window.matchMedia("(min-width: 960px)");
const wide = ref(mq.matches);
const onMq = () => (wide.value = mq.matches);
mq.addEventListener("change", onMq);
onBeforeUnmount(() => mq.removeEventListener("change", onMq));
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
  <main class="page" :class="{ 'tree-wide': wide }">
    <h1 v-if="!wide" class="page-title">Древо</h1>

    <div v-if="focusPerson && !wide" class="focus-head">
      <RouterLink :to="`/person/${encodeURIComponent(focusPerson.id)}`" class="focus-link">
        <Avatar :person="focusPerson" />
        <div class="main">
          <div class="name">{{ tree.name(focusPerson.id) }}</div>
          <div class="meta">Открыть страницу</div>
        </div>
        <Icon name="chevron" :size="18" />
      </RouterLink>
      <button v-if="focusId !== tree.rootId" class="mini-btn" @click="go(tree.rootId!)"><Icon name="user" :size="16" /> Ко мне</button>
    </div>

    <div v-if="!wide" class="seg views" role="tablist" aria-label="Вид древа">
      <button v-for="v in VIEWS" :key="v.id" role="tab" :class="{ on: view === v.id }" :aria-selected="view === v.id" @click="view = v.id">{{ v.label }}</button>
    </div>

    <p v-if="!focusId" class="sub">Дерево ещё не загружено.</p>
    <template v-else>
      <DesktopTree v-if="wide" :focus-id="focusId" @centre="go" @open="openPerson" @add="add" />
      <HourglassView v-else-if="view === 'hourglass'" :focus-id="focusId" @centre="go" @open="openPerson" @add="add" />
      <FanView v-else :focus-id="focusId" @pick="(id) => (peek = id)" @add="add" />
    </template>


    <Teleport to="body">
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
    </Teleport>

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
