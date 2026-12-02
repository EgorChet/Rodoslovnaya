<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import Icon from "@/components/Icon.vue";
import { initials } from "@/shared/format";
import { useTree } from "@/stores/tree";

const props = defineProps<{ id: string; relation?: boolean; extra?: string; as?: "div" }>();
const tree = useTree();
const p = computed(() => tree.person(props.id));
</script>

<template>
  <component :is="as ?? RouterLink" v-if="p" :to="as ? undefined : `/person/${encodeURIComponent(id)}`" class="row">
    <div class="avatar" :class="p.sex">{{ initials(p) }}</div>
    <div class="main">
      <div class="name">{{ tree.name(id) }}</div>
      <div class="meta">
        <span v-if="tree.years(id)">{{ tree.years(id) }}</span>
        <span v-if="relation && tree.relation(id)"> · {{ tree.relation(id) }}</span>
        <span v-if="extra"> · {{ extra }}</span>
      </div>
    </div>
    <span class="chev"><Icon name="chevron" :size="18" /></span>
  </component>
</template>
