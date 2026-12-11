<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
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
const more = ref(false);
const saved = ref(false);
const error = ref("");
let ready = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let pending: Promise<void> = Promise.resolve();

onBeforeUnmount(() => clearTimeout(timer));

const editing = computed(() => props.editing);
watch(editing, (on) => on && start(), { immediate: true });
function start() {
  ready = false;
  caption.value = props.photo.caption;
  year.value = props.photo.year;
  place.value = props.photo.place ?? "";
  album.value = props.photo.album;
  ids.value = [...props.photo.person_ids];
  more.value = Boolean(props.photo.caption || props.photo.year || props.photo.place);
  saved.value = false;
  error.value = "";
  setTimeout(() => (ready = true), 0);
}
const current = () => ({ caption: caption.value.trim(), year: year.value.trim(), place: place.value.trim(), album: album.value.trim(), person_ids: [...ids.value] });

/** Every tap is saved at once (after a short pause for typing), so there is no "Save" to remember. */
function persist() {
  const patch = current();
  pending = pending.then(async () => {
    try {
      await updatePhoto(await auth.accessToken(), props.photo.id, patch);
      saved.value = true;
      error.value = "";
    } catch {
      error.value = "Не удалось сохранить. Проверьте интернет.";
    }
  });
}
watch([caption, year, place, album, ids], () => {
  if (!ready) return;
  saved.value = false;
  clearTimeout(timer);
  timer = setTimeout(persist, 350);
}, { deep: true });

async function done() {
  clearTimeout(timer);
  if (!saved.value) persist();
  await pending;
  if (error.value) return;
  emit("changed", current());
  emit("update:editing", false);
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
    <div v-else class="card" style="color: var(--text); max-height: calc(62vh / var(--ui-zoom, 1)); overflow: auto">
      <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4px">
        <b>Отметить фото</b>
        <span class="faint">{{ saved ? "Сохранено ✓" : "Сохраняется само" }}</span>
      </div>
      <label class="label">Альбом</label>
      <AlbumPicker v-model="album" :extra="albums" />
      <label class="label">Кто на фото</label>
      <PeopleTagger v-model="ids" :suggest="suggest" />
      <button type="button" class="link-back" style="min-height: 44px; margin-top: 6px" @click="more = !more">{{ more ? "Скрыть" : "Ещё: подпись, год, место (необязательно)" }}</button>
      <template v-if="more">
        <label class="label">Подпись</label>
        <input v-model="caption" class="input" maxlength="300" autocomplete="off" />
        <label class="label">Год</label>
        <input v-model="year" class="input" maxlength="20" inputmode="numeric" autocomplete="off" />
        <label class="label">Место (где снято)</label>
        <input v-model="place" class="input" maxlength="120" autocomplete="off" placeholder="Например: село Ладыжино" />
      </template>
      <p v-if="error" class="err">{{ error }}</p>
      <div class="done-bar"><button class="btn block" @click="done">Готово</button></div>
    </div>
  </div>
</template>

<style scoped>
.done-bar { position: sticky; bottom: -16px; margin: 12px -16px -16px; padding: 12px 16px 16px; background: var(--surface); }
</style>
