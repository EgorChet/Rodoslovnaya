<script setup lang="ts">
/** The mark: a small family tree. `animated` grows the branches and pops the nodes (used as the loader). */
defineProps<{ size?: number; animated?: boolean; plate?: boolean }>();
</script>

<template>
  <svg :width="size ?? 64" :height="size ?? 64" viewBox="0 0 64 64" role="img" aria-label="Родословная" :class="{ 'logo-anim': animated }">
    <rect v-if="plate !== false" width="64" height="64" rx="15" fill="var(--accent)" />
    <g fill="none" :stroke="plate !== false ? 'var(--accent-ink)' : 'var(--accent)'" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path class="b b1" pathLength="1" d="M32 43.5V40M18 40H46M18 40V36M46 40V36" />
      <path class="b b2" pathLength="1" d="M18 28V24M11 24H25M11 24V20M25 24V20" />
      <path class="b b2" pathLength="1" d="M46 28V24M39 24H53M39 24V20M53 24V20" />
    </g>
    <g :fill="plate !== false ? 'var(--accent-ink)' : 'var(--accent)'">
      <circle class="n n0" cx="32" cy="48" r="4.5" />
      <circle class="n n1" cx="18" cy="32" r="4" />
      <circle class="n n1" cx="46" cy="32" r="4" />
      <circle class="n n2" cx="11" cy="16" r="4" />
      <circle class="n n2" cx="25" cy="16" r="4" />
      <circle class="n n2" cx="39" cy="16" r="4" />
      <circle class="n n2" cx="53" cy="16" r="4" />
    </g>
  </svg>
</template>
