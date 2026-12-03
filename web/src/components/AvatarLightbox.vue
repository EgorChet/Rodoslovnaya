<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { photoUrl } from "@/shared/api";
import { useAuth } from "@/stores/auth";

/** A profile photo shown large. Tap anywhere or the button to close. */
const props = defineProps<{ path: string; name: string }>();
const emit = defineEmits<{ close: [] }>();
const auth = useAuth();
const src = ref("");
function key(e: KeyboardEvent) {
  if (e.key === "Escape") emit("close");
}
onMounted(async () => {
  window.addEventListener("keydown", key);
  try {
    src.value = await photoUrl(await auth.accessToken(), props.path);
  } catch {
    emit("close");
  }
});
onBeforeUnmount(() => window.removeEventListener("keydown", key));
</script>

<template>
  <div class="av-lb" role="dialog" aria-modal="true" @click="emit('close')">
    <img v-if="src" :src="src" :alt="name" />
    <div class="av-name">{{ name }}</div>
    <button class="av-x" @click.stop="emit('close')"><span aria-hidden="true">✕</span> Закрыть</button>
  </div>
</template>

<style scoped>
.av-lb { position: fixed; inset: 0; z-index: 100; background: #0b0a09; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 20px; }
.av-lb img { width: min(92vw, 78dvh); aspect-ratio: 1; object-fit: cover; border-radius: 50%; }
.av-name { color: #fff; font-family: var(--font-name); font-size: 22px; text-align: center; }
.av-x { min-height: 48px; padding: 0 20px; border-radius: 999px; background: rgba(255, 255, 255, 0.16); color: #fff; font-weight: 600; }
</style>
