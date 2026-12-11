<script setup lang="ts">
import { onMounted, ref } from "vue";
import LinkText from "@/components/LinkText.vue";

/** A long note: shows the first lines, with a clear button to read the rest. */
defineProps<{ text: string }>();
const open = ref(false);
const long = ref(false);
const el = ref<HTMLElement | null>(null);
onMounted(() => {
  if (el.value) long.value = el.value.scrollHeight > el.value.clientHeight + 4;
});
</script>

<template>
  <div class="card">
    <div ref="el" class="note" :class="{ clamp: !open }"><LinkText :text="text" /></div>
    <button v-if="long || open" class="mini-btn" style="margin-top: 8px" @click="open = !open">{{ open ? "Свернуть" : "Читать полностью" }}</button>
  </div>
</template>

<style scoped>
.note { white-space: pre-wrap; font-size: 16px; line-height: 1.55; }
.note.clamp { display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; }
</style>
