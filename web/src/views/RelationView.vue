<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { kinship } from "@core/kinship";
import Icon from "@/components/Icon.vue";
import PersonPicker from "@/components/PersonPicker.vue";
import { useTree } from "@/stores/tree";

const tree = useTree();
const router = useRouter();
const a = ref<string | null>(tree.rootId ?? null);
const b = ref<string | null>(null);

const result = computed<{ big: string; small: string } | null>(() => {
  if (!tree.tree || !a.value || !b.value) return null;
  if (a.value === b.value) return { big: "Это один и тот же человек", small: "" };
  const k = kinship(tree.tree, a.value, b.value);
  if (!k.label) return { big: "Родство в древе не найдено", small: "Возможно, нужно добавить недостающих родных." };
  const label = k.label.charAt(0).toUpperCase() + k.label.slice(1);
  return { big: label, small: `${tree.name(b.value)} для человека «${tree.name(a.value)}»` };
});
function swap() {
  [a.value, b.value] = [b.value, a.value];
}
</script>

<template>
  <main class="page narrow">
    <button class="link-back" @click="router.back()"><Icon name="back" :size="20" />Назад</button>
    <h1 class="page-title">Кто кем приходится</h1>
    <p class="sub" style="margin: 0 4px 12px">Выберите двух людей, и приложение скажет, кто они друг другу.</p>
    <PersonPicker v-model="a" label="Первый человек" />
    <button v-if="a && b" class="btn ghost block" style="margin: 10px 0" @click="swap">Поменять местами</button>
    <div style="height: 10px"></div>
    <PersonPicker v-model="b" label="Второй человек" />
    <div v-if="result" class="card rel-result">
      <div class="rel-big">{{ result.big }}</div>
      <div v-if="result.small" class="faint" style="margin-top: 6px">{{ result.small }}</div>
    </div>
  </main>
</template>
