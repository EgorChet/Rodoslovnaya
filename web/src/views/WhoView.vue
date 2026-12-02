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
  <main class="page">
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
    <p v-else class="faint pad">Начните вводить имя. В списке будут все, кто есть в древе.</p>

    <button class="btn ghost block" style="margin-top: 20px" @click="skip">Пропустить</button>
  </main>
</template>
