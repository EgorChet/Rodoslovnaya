<script setup lang="ts">
import Logo from "@/components/Logo.vue";
defineProps<{ text?: string }>();
</script>

<template>
  <div class="loader" role="status" aria-live="polite">
    <Logo :size="72" animated :plate="false" />
    <div class="faint">{{ text ?? "Загружаем древо…" }}</div>
  </div>
</template>
