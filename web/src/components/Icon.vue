<script setup lang="ts">
/** One icon set: 24px grid, 1.75 stroke, round caps. No emoji anywhere in the UI. */
defineProps<{ name: string; size?: number }>();
const PATHS: Record<string, string> = {
  home: "M4 11.5 12 5l8 6.5M6 10v9h12v-9M10 19v-5h4v5",
  tree: "M12 15.8V12M6 12h12M6 12V8.2M18 12V8.2M12 15.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4ZM6 3.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4ZM18 3.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4Z",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  more: "M4 7h16M4 12h16M4 17h16",
  search: "m20 20-4.2-4.2M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z",
  chevron: "m9 6 6 6-6 6",
  back: "m15 6-6 6 6 6",
  birth: "M12 3v2.5M5.6 6.6l1.7 1.7M18.4 6.6l-1.7 1.7M3 14h18M7 14a5 5 0 0 1 10 0M5 18h14",
  death: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z",
  marriage: "M9.5 17a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM14.5 17a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z",
  expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  share: "M12 16V4M7.5 8.5 12 4l4.5 4.5M5 13v6h14v-6",
  minus: "M5 12h14",
  plus: "M12 5v14M5 12h14",
  edit: "m4 20 4.2-1 10-10a2 2 0 0 0-2.8-2.8l-10 10L4 20ZM14 7l3 3",
  download: "M12 4v11M7.5 11 12 15.5 16.5 11M5 20h14",
  logout: "M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 8l-4 4 4 4M6 12h10",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20a7.5 7.5 0 0 1 15 0",
  check: "m5 12.5 4.5 4.5L19 7.5",
  map: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11ZM12 12a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z",
  camera: "M4 8h3l1.5-2h7L17 8h3v11H4zM12 16.5a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6Z",
  photo: "M4 6.5h16v11H4zM4 15.5l4.5-4.5 3.5 3.5 2.5-2.5 5.5 5.5M15.5 10h.01",
  chart: "M5 20V10M12 20V4M19 20v-7",
  help: "M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  relation: "M7 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM17 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM7 8.5v3a3 3 0 0 0 3 3h4.5",
  close: "M6 6l12 12M18 6 6 18",
  trash: "M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z",
};
</script>

<template>
  <svg :width="size ?? 24" :height="size ?? 24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path :d="PATHS[name]" />
  </svg>
</template>
