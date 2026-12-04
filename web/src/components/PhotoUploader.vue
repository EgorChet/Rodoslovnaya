<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import AlbumPicker from "@/components/AlbumPicker.vue";
import Icon from "@/components/Icon.vue";
import PeopleTagger from "@/components/PeopleTagger.vue";
import { addPhotoRow, uploadPhotoFile } from "@/shared/api";
import { beginBusy, endBusy } from "@/shared/busy";
import { shrink } from "@/shared/image";
import { useAuth } from "@/stores/auth";

/**
 * Add one or many photos at once: choose several files, paste from the clipboard (button or Ctrl/Cmd+V) or drop them here.
 * Common details (album, place, year, who) apply to all of them; with many photos you can leave "who" empty and tag them later.
 */
const props = defineProps<{ personId?: string; album?: string; albums?: string[] }>();
const emit = defineEmits<{ done: [number] }>();
const auth = useAuth();

type Item = { file: File; url: string };
const items = ref<Item[]>([]);
const caption = ref("");
const year = ref("");
const place = ref("");
const album = ref(props.album ?? "");
const author = ref(auth.actor);
const who = ref<string[]>(props.personId ? [props.personId] : []);
const busy = ref(false);
const progress = ref(0);
const failed = ref(0);
const error = ref("");
const fileInput = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
const showPaste = ref(false);
const more = ref(false);
const many = computed(() => items.value.length > 1);
const quick = ref(false); // several photos chosen at once: upload straight away, no questions

/** Add files; when several come in at once, start uploading right away. */
async function take(files: File[]) {
  const before = items.value.length;
  add(files);
  if (before === 0 && items.value.length > 1) {
    quick.value = true;
    await nextTick();
    await upload();
    quick.value = false;
  }
}

const IMG = /\.(heic|heif|jpe?g|png|webp|gif|bmp)$/i;
function add(files: File[]) {
  const ok = files.filter((f) => f.type.startsWith("image/") || IMG.test(f.name));
  if (!ok.length) {
    error.value = "Выберите фотографии (картинки).";
    return;
  }
  error.value = "";
  items.value = [...items.value, ...ok.map((file) => ({ file, url: URL.createObjectURL(file) }))];
}
function choose(e: Event) {
  const input = e.target as HTMLInputElement;
  void take([...(input.files ?? [])]);
  input.value = "";
}
function removeItem(i: number) {
  URL.revokeObjectURL(items.value[i].url);
  items.value = items.value.filter((_, k) => k !== i);
}

// --- clipboard ---
function onPaste(e: ClipboardEvent) {
  // Safari and iPhone give the picture as an item, not always in .files, so look at both.
  const cd = e.clipboardData;
  const files = [...(cd?.files ?? [])].filter((f) => f.type.startsWith("image/"));
  if (!files.length) {
    for (const it of [...(cd?.items ?? [])]) {
      const f = it.kind === "file" && it.type.startsWith("image/") ? it.getAsFile() : null;
      if (f) files.push(f);
    }
  }
  if (!files.length) {
    if ((e.target as HTMLElement)?.dataset?.pasteZone !== undefined) error.value = "В буфере нет картинки. Скопируйте фото и вставьте ещё раз.";
    return;
  }
  e.preventDefault();
  void take(files.map((f, i) => (f.name ? f : new File([f], `вставлено-${Date.now()}-${i}.png`, { type: f.type }))));
}
async function pasteButton() {
  error.value = "";
  try {
    const found: File[] = [];
    for (const it of await navigator.clipboard.read()) {
      const type = it.types.find((t) => t.startsWith("image/"));
      if (type) found.push(new File([await it.getType(type)], `вставлено-${Date.now()}-${found.length}.${type.split("/")[1]}`, { type }));
    }
    if (!found.length) error.value = "В буфере обмена нет картинки. Скопируйте фото и нажмите ещё раз.";
    else void take(found);
  } catch {
    error.value = "Не удалось прочитать буфер. Нажмите ⌘V (на Windows Ctrl+V), когда открыт этот раздел.";
  }
}
onMounted(() => window.addEventListener("paste", onPaste));
onBeforeUnmount(() => window.removeEventListener("paste", onPaste));

function clearZone(e: Event) {
  (e.target as HTMLElement).textContent = "";
}
function drop(e: DragEvent) {
  dragging.value = false;
  void take([...(e.dataTransfer?.files ?? [])]);
}

function reset() {
  for (const it of items.value) URL.revokeObjectURL(it.url);
  items.value = [];
  caption.value = "";
  year.value = "";
  place.value = "";
  error.value = "";
  progress.value = 0;
  failed.value = 0;
  who.value = props.personId ? [props.personId] : [];
}

async function upload() {
  if (!items.value.length || busy.value) return;
  const name = auth.isAdmin ? auth.actorName : author.value.trim() || auth.actor || (quick.value ? auth.actorName : "");
  if (!name) {
    error.value = "Напишите, как вас зовут";
    return;
  }
  busy.value = true;
  beginBusy();
  error.value = "";
  progress.value = 0;
  failed.value = 0;
  let okCount = 0;
  const left: Item[] = [];
  const token = await auth.accessToken();
  if (!auth.isAdmin) auth.setActor(name);
  for (const it of items.value) {
    try {
      const [full, thumb] = await Promise.all([shrink(it.file, 1600, 0.82), shrink(it.file, 420, 0.75, 200_000)]);
      const base = `p/${crypto.randomUUID()}`;
      await uploadPhotoFile(token, `${base}-f.jpg`, full);
      await uploadPhotoFile(token, `${base}-t.jpg`, thumb);
      await addPhotoRow(token, {
        person_id: who.value[0] ?? null,
        person_ids: who.value,
        album: album.value.trim(),
        path: `${base}-f.jpg`,
        thumb_path: `${base}-t.jpg`,
        caption: many.value ? "" : caption.value.trim(),
        year: year.value.trim(),
        place: place.value.trim(),
        author: name,
      });
      okCount++;
      URL.revokeObjectURL(it.url);
    } catch {
      failed.value++;
      left.push(it); // keep the ones that failed so they can be retried
    }
    progress.value++;
  }
  items.value = left;
  busy.value = false;
  endBusy();
  if (okCount) emit("done", okCount);
  if (left.length) error.value = `Не загрузилось: ${left.length}. Проверьте интернет и нажмите «Загрузить» ещё раз.`;
  else reset();
}
</script>

<template>
  <div @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="drop">
    <template v-if="!items.length">
      <input ref="fileInput" type="file" accept="image/*" multiple hidden @change="choose" />
      <button class="btn block" :class="{ drag: dragging }" @click="fileInput?.click()"><Icon name="camera" :size="20" />Добавить фото</button>
      <button class="link-back" style="min-height: 44px; margin: 4px 0 0" @click="showPaste = !showPaste">{{ showPaste ? "Скрыть вставку" : "Вставить из буфера обмена" }}</button>
      <div v-if="showPaste">
        <button class="btn ghost block" @click="pasteButton">Вставить скопированное фото</button>
        <div class="paste-zone" contenteditable="true" data-paste-zone role="textbox" aria-label="Место для вставки фото" inputmode="none" @input="clearZone">
          Если кнопка не сработала: нажмите сюда и подержите, затем «Вставить» (на компьютере ⌘V или Ctrl+V)
        </div>
      </div>
      <p v-if="error" class="err">{{ error }}</p>
    </template>

    <div v-else class="card">
      <div class="thumbs" :class="{ small: quick }">
        <div v-for="(it, i) in items" :key="it.url" class="thumb">
          <img :src="it.url" alt="" />
          <button v-if="!busy" class="thumb-x" :aria-label="`Убрать фото ${i + 1}`" @click="removeItem(i)">✕</button>
        </div>
        <button v-if="!busy" class="thumb add" aria-label="Добавить ещё" @click="fileInput?.click()">+</button>
      </div>
      <input ref="fileInput" type="file" accept="image/*" multiple hidden @change="choose" />
      <div class="faint" style="margin-top: 6px">{{ quick ? "Загружаем сразу, подождите…" : `Выбрано фото: ${items.length}` }}</div>

      <template v-if="!quick">
      <label class="label">Альбом</label>
      <AlbumPicker v-model="album" :extra="albums" />
      <label class="label">Кто на {{ many ? "этих фото (на всех сразу, можно оставить пустым)" : "фото (можно несколько)" }}</label>
      <PeopleTagger v-model="who" />
      <button type="button" class="link-back" style="min-height: 44px; margin-top: 6px" @click="more = !more">{{ more ? "Скрыть" : "Ещё: подпись, год, место (необязательно)" }}</button>
      <template v-if="more">
      <label v-if="!many" class="label">Подпись (что на фото)</label>
      <input v-if="!many" v-model="caption" class="input" maxlength="300" autocomplete="off" placeholder="Например: Митрофан с детьми" />
      <label class="label">Год (если знаете)</label>
      <input v-model="year" class="input" maxlength="20" inputmode="numeric" autocomplete="off" placeholder="1915" />
      <label class="label">Место (где снято)</label>
      <input v-model="place" class="input" maxlength="120" autocomplete="off" placeholder="Например: село Ладыжино" />
      </template>
      <template v-if="!auth.isAdmin && !auth.actor">
        <label class="label">Ваше имя</label>
        <input v-model="author" class="input" autocomplete="name" placeholder="Например: бабушка Галя" />
      </template>
      </template>
      <p v-if="error" class="err">{{ error }}</p>
      <div v-if="busy" class="bar" role="progressbar" :aria-valuenow="progress" :aria-valuemax="items.length">
        <div :style="{ width: (progress / items.length) * 100 + '%' }"></div>
      </div>
      <div v-if="!quick" style="display: flex; gap: 8px; margin-top: 12px">
        <button class="btn ghost" style="flex: 1" :disabled="busy" @click="reset">Отмена</button>
        <button class="btn" style="flex: 2" :disabled="busy" @click="upload">{{ busy ? `Загружаем ${progress + 1} из ${items.length}…` : items.length > 1 ? `Загрузить ${items.length} фото` : "Загрузить" }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.thumbs.small { grid-template-columns: repeat(auto-fill, minmax(52px, 1fr)); }
.thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 6px; }
.thumb { position: relative; aspect-ratio: 1; border-radius: 10px; overflow: hidden; background: var(--surface-alt); }
.thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.thumb-x { position: absolute; top: 2px; right: 2px; width: 30px; height: 30px; min-height: 30px; border-radius: 50%; background: rgba(0, 0, 0, 0.6); color: #fff; font-size: 13px; display: grid; place-items: center; }
.thumb.add { border: 2px dashed var(--border); font-size: 28px; color: var(--text-muted); background: transparent; }
.paste-zone { margin-top: 8px; padding: 14px; border: 2px dashed var(--border); border-radius: 14px; text-align: center; color: var(--text-muted); line-height: 1.4; outline: none; user-select: text; -webkit-user-select: text; }
.paste-zone:focus { border-color: var(--accent); color: var(--text); }
.paste-zone small { color: var(--text-faint); }
.drag { outline: 3px dashed var(--accent); outline-offset: 3px; }
.bar { height: 8px; border-radius: 4px; background: var(--surface-alt); margin-top: 12px; overflow: hidden; }
.bar > div { height: 100%; background: var(--accent); transition: width 200ms var(--ease-out); }
</style>
