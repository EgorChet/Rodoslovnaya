<script setup lang="ts">
import { computed } from "vue";

/** Plain text where web addresses become links that open in a new tab. No HTML from the text is rendered. */
const props = defineProps<{ text: string }>();

// http(s)://… or a bare domain with a path (veterani.1tv.ru/id/27765); trailing punctuation stays text.
const URL_RE = /(https?:\/\/[^\s<>«»"]+|\b(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>«»"]*)/gi;
const TRAIL_RE = /[.,;:!?)\]]+$/;

const parts = computed(() => {
  const out: { text: string; href?: string }[] = [];
  let last = 0;
  for (const m of props.text.matchAll(URL_RE)) {
    let url = m[0];
    const start = m.index ?? 0;
    const trail = url.match(TRAIL_RE)?.[0] ?? "";
    if (trail) url = url.slice(0, -trail.length);
    if (start > last) out.push({ text: props.text.slice(last, start) });
    out.push({ text: url, href: /^https?:\/\//i.test(url) ? url : `https://${url}` });
    last = start + url.length;
  }
  if (last < props.text.length) out.push({ text: props.text.slice(last) });
  return out;
});
</script>

<template>
  <template v-for="(p, i) in parts" :key="i"><a v-if="p.href" :href="p.href" target="_blank" rel="noopener noreferrer" class="note-link">{{ p.text }}</a><template v-else>{{ p.text }}</template></template>
</template>

<style scoped>
.note-link { color: var(--accent, #a0522d); text-decoration: underline; text-underline-offset: 2px; overflow-wrap: anywhere; }
</style>
