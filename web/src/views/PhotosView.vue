<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import PhotoWho from "@/components/PhotoWho.vue";
import PhotoUploader from "@/components/PhotoUploader.vue";
import { askConfirm } from "@/shared/confirm";
import { hidePhoto, listAllPhotos, photoUrl, type PhotoRow } from "@/shared/api";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

const auth = useAuth();
const tree = useTree();
const photos = ref<PhotoRow[]>([]);
const thumbs = ref<Record<string, string>>({});
const album = ref<string | null>(null); // null = all
const open = ref<PhotoRow | null>(null);
const openUrl = ref("");
const loading = ref(true);

async function load() {
  loading.value = true;
  try {
    const token = await auth.accessToken();
    photos.value = await listAllPhotos(token);
    for (const p of photos.value) {
      if (thumbs.value[p.id]) continue;
      photoUrl(token, p.thumb_path).then((u) => (thumbs.value = { ...thumbs.value, [p.id]: u })).catch(() => undefined);
    }
  } catch {
    photos.value = [];
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const albums = computed(() => {
  const m = new Map<string, number>();
  for (const p of photos.value) m.set(p.album, (m.get(p.album) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => (a[0] === "" ? 1 : b[0] === "" ? -1 : a[0].localeCompare(b[0], "ru")));
});
const albumNames = computed(() => albums.value.map((a) => a[0]).filter(Boolean));
const shown = computed(() => (album.value === null ? photos.value : photos.value.filter((p) => p.album === album.value)));

async function show(p: PhotoRow) {
  open.value = p;
  openUrl.value = thumbs.value[p.id] ?? "";
  try {
    openUrl.value = await photoUrl(await auth.accessToken(), p.path);
  } catch {
    /* keep the small one */
  }
}
const canDelete = (p: PhotoRow) => auth.isAdmin || p.author === auth.actorName;
async function hide(p: PhotoRow) {
  if (!(await askConfirm("Удалить это фото?", "Оно пропадёт у всех. Вернуть сможет только администратор."))) return;
  try {
    await hidePhoto(await auth.accessToken(), p.id);
    open.value = null;
    photos.value = photos.value.filter((x) => x.id !== p.id);
  } catch {
    /* ignore */
  }
}
</script>

<template>
  <main class="page">
    <h1 class="page-title">Фото</h1>
    <p v-if="auth.demo" class="sub pad">В демо фото не загружаются. Войдите по паролю семьи.</p>
    <template v-else>
      <PhotoUploader :albums="albumNames" :album="album ?? ''" @done="load" />

      <div v-if="albums.length" class="chips-row">
        <button class="chip-btn" :class="{ on: album === null }" @click="album = null">Все ({{ photos.length }})</button>
        <button v-for="[name, n] in albums" :key="name" class="chip-btn" :class="{ on: album === name }" @click="album = name">{{ name || "Без альбома" }} ({{ n }})</button>
      </div>

      <p v-if="loading" class="sub pad">Загружаем…</p>
      <p v-else-if="!photos.length" class="sub pad">Фото пока нет. Добавьте первое: оно сожмётся само, и его увидит вся семья.</p>
      <div v-else class="photo-grid" style="margin-top: 12px">
        <button v-for="p in shown" :key="p.id" class="photo" :aria-label="p.caption || 'Фото'" @click="show(p)">
          <img v-if="thumbs[p.id]" :src="thumbs[p.id]" alt="" />
          <span v-else class="photo-wait"></span>
        </button>
      </div>
    </template>

    <Transition name="sheet" appear>
      <div v-if="open" class="lightbox" @click.self="open = null">
        <div class="lightbox-inner">
          <img :src="openUrl" :alt="open.caption" />
          <div class="lightbox-cap">
            <div v-if="open.caption" style="font-size: 17px">{{ open.caption }}</div>
            <div class="faint">{{ [open.year, open.place, open.album, open.author].filter(Boolean).join(" · ") }}</div>
            <PhotoWho :photo="open" :albums="albumNames" @changed="(c) => Object.assign(open!, c)" />
          </div>
          <div style="display: flex; gap: 8px; margin-top: 8px">
            <button class="btn ghost" style="flex: 1" @click="open = null">Закрыть</button>
            <button v-if="canDelete(open)" class="btn danger" style="flex: 1" @click="hide(open)">Удалить фото</button>
          </div>
        </div>
      </div>
    </Transition>
  </main>
</template>
