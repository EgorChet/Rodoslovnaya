<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import Loader from "@/components/Loader.vue";
import PersonRow from "@/components/PersonRow.vue";
import { useTree } from "@/stores/tree";

const tree = useTree();
const router = useRouter();
const query = ref("");
const results = computed(() => tree.search(query.value, 20));
/** Living relatives, so someone who does not want to type can simply pick themselves. */
const living = computed(() =>
  Object.values(tree.tree?.persons ?? {})
    .filter((p) => !p.death && p.given.trim() && !/^неизвестно/i.test(p.given) && (p.birth?.date?.year ?? 2000) >= 1935)
    .sort((a, b) => a.surname.localeCompare(b.surname, "ru") || a.given.localeCompare(b.given, "ru"))
    .slice(0, 80),
);

function choose(id: string) {
  tree.setMe(id);
  void router.replace("/");
}
function skip() {
  try {
    localStorage.setItem("rodoslovnaya.me.skipped", "1");
  } catch {
    /* ignore */
  }
  void router.replace("/");
}
</script>

<template>
  <main class="page narrow">
    <h1 class="page-title">Кто вы в этом древе?</h1>
    <p class="sub" style="margin: -6px 0 16px">Найдите себя. Древо и родство («дедушка», «двоюродный брат») будут считаться от вас. Выбор можно сменить в разделе «Ещё».</p>

    <label class="search">
      <Icon name="search" :size="20" />
      <input v-model="query" type="search" placeholder="Имя или фамилия" enterkeyhint="search" autocomplete="off" autocapitalize="off" autofocus />
    </label>

    <Loader v-if="tree.loading && !tree.tree" />
    <template v-else-if="query.trim()">
      <p v-if="!results.length" class="sub pad">Никого не нашли. Попробуйте только фамилию.</p>
      <button v-for="p in results" :key="p.id" class="pick" @click="choose(p.id)">
        <PersonRow :id="p.id" as="div" />
      </button>
    </template>
    <template v-else>
      <div class="section-title">Или выберите из списка</div>
      <button v-for="p in living" :key="p.id" class="pick" @click="choose(p.id)">
        <PersonRow :id="p.id" as="div" />
      </button>
    </template>

    <button class="btn ghost block" style="margin-top: 20px" @click="skip">Пропустить</button>
  </main>
</template>
