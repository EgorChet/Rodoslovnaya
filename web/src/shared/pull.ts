import { ref } from "vue";

/** How far the page is pulled down right now (px) and whether a finger is still holding it. Shared by PullRefresh and App. */
export const pullOffset = ref(0);
export const pullHeld = ref(false);
/** True while the page is displaced, including the spring-back after letting go (so the move can animate). */
export const pullActive = ref(false);
