<script setup lang="ts">
import { ref } from "vue";
import { RouterLink } from "vue-router";
import PeopleTagger from "@/components/PeopleTagger.vue";
import { setPhotoPeople, type PhotoRow } from "@/shared/api";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/** "On the photo: ..." under an open photo, with a button to change who is on it. */
const props = defineProps<{ photo: PhotoRow }>();
const emit = defineEmits<{ changed: [string[]] }>();
const auth = useAuth();
const tree = useTree();
const editing = ref(false);
const ids = ref<string[]>([]);
const busy = ref(false);
const error = ref("");

function start() {
  ids.value = [...props.photo.person_ids];
  editing.value = true;
}
async function save() {
  busy.value = true;
  error.value = "";
  try {
    await setPhotoPeople(await auth.accessToken(), props.photo.id, ids.value);
    emit("changed", ids.value);
    editing.value = false;
  } catch {
    error.value = "Не удалось сохранить";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="who">
    <template v-if="!editing">
      <div v-if="photo.person_ids.length" class="tag-chips">
        <span class="faint" style="color: #ccc">На фото:</span>
        <RouterLink v-for="id in photo.person_ids" :key="id" :to="`/person/${encodeURIComponent(id)}`" class="chip tag">{{ tree.name(id) }}</RouterLink>
      </div>
      <button class="mini-btn" style="margin-top: 6px" @click="start">{{ photo.person_ids.length ? "Изменить, кто на фото" : "Отметить, кто на фото" }}</button>
    </template>
    <div v-else class="card" style="color: var(--text)">
      <div style="font-weight: 600; margin-bottom: 6px">Кто на фото</div>
      <PeopleTagger v-model="ids" />
      <p v-if="error" class="err">{{ error }}</p>
      <div style="display: flex; gap: 8px; margin-top: 10px">
        <button class="btn ghost" style="flex: 1" :disabled="busy" @click="editing = false">Отмена</button>
        <button class="btn" style="flex: 2" :disabled="busy" @click="save">Сохранить</button>
      </div>
    </div>
  </div>
</template>
