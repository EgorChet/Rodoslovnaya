<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { Person } from "@core/types";
import { photoUrl } from "@/shared/api";
import { initials } from "@/shared/format";
import { useAuth } from "@/stores/auth";

/** A person's avatar: the main photo if there is one, otherwise the initials on a tinted circle. */
const props = defineProps<{ person: Person; big?: boolean; small?: boolean }>();
const auth = useAuth();
const url = ref("");
const failed = ref(false);

async function load() {
  url.value = "";
  failed.value = false;
  if (!props.person.avatar || auth.demo) return;
  try {
    url.value = await photoUrl(await auth.accessToken(), props.person.avatar);
  } catch {
    failed.value = true;
  }
}
watch(() => props.person.avatar, load, { immediate: true });
const text = computed(() => initials(props.person));
</script>

<template>
  <div class="avatar" :class="[person.sex, { big, small }]" :style="url ? { padding: 0, overflow: 'hidden' } : undefined">
    <img v-if="url && !failed" :src="url" alt="" style="width: 100%; height: 100%; object-fit: cover; display: block" @error="failed = true" />
    <template v-else>{{ text }}</template>
  </div>
</template>
