<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import AlbumPicker from "@/components/AlbumPicker.vue";
import PeopleTagger from "@/components/PeopleTagger.vue";
import { updatePhoto, type PhotoRow } from "@/shared/api";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/** Under an open photo: who is on it, and an editor for caption, year, place, folder and people. */
const props = defineProps<{ photo: PhotoRow; albums?: string[]; suggest?: string[]; editing: boolean }>();
const emit = defineEmits<{ changed: [Partial<PhotoRow>]; "update:editing": [boolean] }>();
const auth = useAuth();
const tree = useTree();
const caption = ref("");
const year = ref("");
const place = ref("");
const album = ref("");
const ids = ref<string[]>([]);
const busy = ref(false);
const error = ref("");

const editing = computed(() => props.editing);
watch(editing, (on) => on && start(), { immediate: true });
function start() {
  caption.value = props.photo.caption;
  year.value = props.photo.year;
  place.value = props.photo.place ?? "";
  album.value = props.photo.album;
  ids.value = [...props.photo.person_ids];
  error.value = "";
}
async function save() {
  busy.value = true;
  error.value = "";
  const patch = { caption: caption.value.trim(), year: year.value.trim(), place: place.value.trim(), album: album.value.trim(), person_ids: ids.value };
  try {
    await updatePhoto(await auth.accessToken(), props.photo.id, patch);
    emit("changed", patch);
    emit("update:editing", false);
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
    </template>
    <div v-else class="card" style="color: var(--text); max-height: 70vh; overflow: auto">
      <div style="font-weight: 600; margin-bottom: 6px">Изменить фото</div>
      <label class="label">Подпись</label>
      <input v-model="caption" class="input" maxlength="300" autocomplete="off" />
      <label class="label">Год</label>
      <input v-model="year" class="input" maxlength="20" inputmode="numeric" autocomplete="off" />
      <label class="label">Место (где снято)</label>
      <input v-model="place" class="input" maxlength="120" autocomplete="off" placeholder="Например: село Ладыжино" />
      <label class="label">Папка (альбом)</label>
      <AlbumPicker v-model="album" :extra="albums" />
      <label class="label">Кто на фото</label>
      <PeopleTagger v-model="ids" :suggest="suggest" />
      <p v-if="error" class="err">{{ error }}</p>
      <div style="display: flex; gap: 8px; margin-top: 10px">
        <button class="btn ghost" style="flex: 1" :disabled="busy" @click="emit('update:editing', false)">Отмена</button>
        <button class="btn" style="flex: 2" :disabled="busy" @click="save">{{ busy ? "Сохраняем…" : "Сохранить" }}</button>
      </div>
    </div>
  </div>
</template>
