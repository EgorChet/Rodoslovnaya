<script setup lang="ts">
import { computed, ref } from "vue";
import { addPhotoRow, uploadPhotoFile } from "@/shared/api";
import { shrink } from "@/shared/image";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/**
 * Pick a photo, add a caption, year, album and (optionally) who is on it. It is shrunk on the phone, then stored.
 * `personId` fixes the person (photo added from a person page); without it the person can be chosen or left empty.
 */
const props = defineProps<{ personId?: string; album?: string; albums?: string[] }>();
const emit = defineEmits<{ done: [] }>();
const auth = useAuth();
const tree = useTree();

const picked = ref<File | null>(null);
const previewUrl = ref("");
const caption = ref("");
const year = ref("");
const album = ref(props.album ?? "");
const author = ref(auth.actor);
const who = ref<string | null>(props.personId ?? null);
const query = ref("");
const busy = ref(false);
const error = ref("");
const fileInput = ref<HTMLInputElement | null>(null);
const results = computed(() => (props.personId ? [] : tree.search(query.value, 6)));

function choose(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = "";
  if (!f) return;
  if (!f.type.startsWith("image/") && !/\.(heic|heif|jpe?g|png|webp)$/i.test(f.name)) {
    error.value = "Выберите фотографию (картинку).";
    return;
  }
  error.value = "";
  picked.value = f;
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = URL.createObjectURL(f);
}
function cancel() {
  picked.value = null;
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = "";
  caption.value = "";
  year.value = "";
  error.value = "";
  query.value = "";
  if (!props.personId) who.value = null;
}

async function upload() {
  if (!picked.value || busy.value) return;
  const name = auth.isAdmin ? auth.actorName : author.value.trim();
  if (!name) {
    error.value = "Напишите, как вас зовут";
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    const token = await auth.accessToken();
    const [full, thumb] = await Promise.all([shrink(picked.value, 1600, 0.82), shrink(picked.value, 420, 0.75, 200_000)]);
    const base = `p/${crypto.randomUUID()}`;
    await uploadPhotoFile(token, `${base}-f.jpg`, full);
    await uploadPhotoFile(token, `${base}-t.jpg`, thumb);
    if (!auth.isAdmin) auth.setActor(name);
    await addPhotoRow(token, { person_id: who.value, album: album.value.trim(), path: `${base}-f.jpg`, thumb_path: `${base}-t.jpg`, caption: caption.value.trim(), year: year.value.trim(), author: name });
    cancel();
    emit("done");
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось загрузить";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div>
    <template v-if="!picked">
      <input ref="fileInput" type="file" accept="image/*" hidden @change="choose" />
      <button class="btn block" @click="fileInput?.click()">Добавить фото</button>
      <p v-if="error" class="err">{{ error }}</p>
    </template>
    <div v-else class="card">
      <img :src="previewUrl" alt="Выбранное фото" style="width: 100%; max-height: 280px; object-fit: contain; border-radius: 12px; background: var(--surface-alt)" />
      <label class="label">Подпись (что на фото)</label>
      <input v-model="caption" class="input" maxlength="300" autocomplete="off" placeholder="Например: Митрофан с детьми" />
      <label class="label">Год (если знаете)</label>
      <input v-model="year" class="input" maxlength="20" inputmode="numeric" autocomplete="off" placeholder="1915" />
      <label class="label">Альбом (папка)</label>
      <input v-model="album" class="input" maxlength="60" list="album-list" autocomplete="off" placeholder="Например: Свадьбы, Ладыжино" />
      <datalist id="album-list"><option v-for="a in albums ?? []" :key="a" :value="a" /></datalist>
      <template v-if="!personId">
        <label class="label">Кто на фото (необязательно)</label>
        <div v-if="who" class="chip" style="display: inline-flex; gap: 8px; align-items: center">
          {{ tree.name(who) }}
          <button type="button" aria-label="Убрать" style="min-height: 28px; padding: 0 6px" @click="who = null">✕</button>
        </div>
        <template v-else>
          <input v-model="query" class="input" autocomplete="off" placeholder="Начните вводить имя" />
          <button v-for="p in results" :key="p.id" type="button" class="pick" @click="(who = p.id), (query = '')">
            <span class="row plain" style="min-height: 48px"><span class="main"><span class="name">{{ tree.name(p.id) }}</span> <span class="meta">{{ tree.years(p.id) }}</span></span></span>
          </button>
        </template>
      </template>
      <template v-if="!auth.isAdmin">
        <label class="label">Ваше имя</label>
        <input v-model="author" class="input" autocomplete="name" placeholder="Например: бабушка Галя" />
      </template>
      <p v-if="error" class="err">{{ error }}</p>
      <div style="display: flex; gap: 8px; margin-top: 12px">
        <button class="btn ghost" style="flex: 1" :disabled="busy" @click="cancel">Отмена</button>
        <button class="btn" style="flex: 2" :disabled="busy" @click="upload">{{ busy ? "Загружаем…" : "Загрузить" }}</button>
      </div>
    </div>
  </div>
</template>
