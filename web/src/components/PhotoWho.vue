<script setup lang="ts">
import { ref } from "vue";
import { RouterLink } from "vue-router";
import PeopleTagger from "@/components/PeopleTagger.vue";
import { updatePhoto, type PhotoRow } from "@/shared/api";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/** Under an open photo: who is on it, and an editor for caption, year, place, folder and people. */
const props = defineProps<{ photo: PhotoRow; albums?: string[] }>();
const emit = defineEmits<{ changed: [Partial<PhotoRow>] }>();
const auth = useAuth();
const tree = useTree();
const editing = ref(false);
const caption = ref("");
const year = ref("");
const place = ref("");
const album = ref("");
const ids = ref<string[]>([]);
const busy = ref(false);
const error = ref("");

function start() {
  caption.value = props.photo.caption;
  year.value = props.photo.year;
  place.value = props.photo.place ?? "";
  album.value = props.photo.album;
  ids.value = [...props.photo.person_ids];
  error.value = "";
  editing.value = true;
}
async function save() {
  busy.value = true;
  error.value = "";
  const patch = { caption: caption.value.trim(), year: year.value.trim(), place: place.value.trim(), album: album.value.trim(), person_ids: ids.value };
  try {
    await updatePhoto(await auth.accessToken(), props.photo.id, patch);
    emit("changed", patch);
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
      <button class="btn ghost" style="margin-top: 8px; width: 100%" @click="start">Изменить подпись, папку, место, людей</button>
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
      <input v-model="album" class="input" maxlength="60" list="edit-album-list" autocomplete="off" placeholder="Без папки" />
      <datalist id="edit-album-list"><option v-for="a in albums ?? []" :key="a" :value="a" /></datalist>
      <label class="label">Кто на фото</label>
      <PeopleTagger v-model="ids" />
      <p v-if="error" class="err">{{ error }}</p>
      <div style="display: flex; gap: 8px; margin-top: 10px">
        <button class="btn ghost" style="flex: 1" :disabled="busy" @click="editing = false">Отмена</button>
        <button class="btn" style="flex: 2" :disabled="busy" @click="save">{{ busy ? "Сохраняем…" : "Сохранить" }}</button>
      </div>
    </div>
  </div>
</template>
