<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import PhotoViewer from "@/components/PhotoViewer.vue";
import Icon from "@/components/Icon.vue";
import { plural } from "@/shared/format";
import PhotoUploader from "@/components/PhotoUploader.vue";
import { listAllPhotos, photoUrl, type PhotoRow } from "@/shared/api";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

const auth = useAuth();
const tree = useTree();
const photos = ref<PhotoRow[]>([]);
const thumbs = ref<Record<string, string>>({});
const album = ref<string | null>(null); // null = all
const view = ref<"all" | "albums">("all");
const albumQuery = ref("");
const open = ref<PhotoRow | null>(null);
const loading = ref(true);
const loadError = ref(false);

async function load() {
  loading.value = true;
  try {
    const token = await auth.accessToken();
    photos.value = await listAllPhotos(token);
    for (const p of photos.value) {
      if (thumbs.value[p.id]) continue;
      photoUrl(token, p.thumb_path).then((u) => (thumbs.value = { ...thumbs.value, [p.id]: u })).catch(() => undefined);
    }
    loadError.value = false;
  } catch {
    // keep what is already on screen; say clearly that the list could not be refreshed
    loadError.value = true;
  } finally {
    loading.value = false;
  }
}
onMounted(load);
onMounted(() => window.addEventListener("rodoslovnaya:refresh", load));
onBeforeUnmount(() => window.removeEventListener("rodoslovnaya:refresh", load));

const albums = computed(() => {
  const m = new Map<string, number>();
  for (const p of photos.value) m.set(p.album, (m.get(p.album) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => (a[0] === "" ? 1 : b[0] === "" ? -1 : a[0].localeCompare(b[0], "ru")));
});
/** Album tiles: newest activity first, each with the latest photo as its cover. */
const tiles = computed(() => {
  const m = new Map<string, { name: string; n: number; cover: PhotoRow }>();
  for (const p of photos.value) {
    const t = m.get(p.album);
    if (!t) m.set(p.album, { name: p.album, n: 1, cover: p });
    else {
      t.n++;
      if (p.created_at > t.cover.created_at) t.cover = p;
    }
  }
  const q = albumQuery.value.trim().toLowerCase();
  return [...m.values()]
    .filter((t) => !q || (t.name || "без альбома").toLowerCase().includes(q))
    .sort((a, b) => (a.name === "" ? 1 : b.name === "" ? -1 : b.cover.created_at.localeCompare(a.cover.created_at)));
});
function openAlbum(name: string | null) {
  album.value = name;
  view.value = "all";
}
const albumTitle = computed(() => (album.value === UNTAGGED ? "Без отметок" : album.value === "" ? "Без альбома" : album.value ?? ""));
const albumNames = computed(() => albums.value.map((a) => a[0]).filter(Boolean));
const UNTAGGED = "\u0000untagged";
const untagged = computed(() => photos.value.filter((p) => !p.person_ids.length));
const shown = computed(() => (album.value === null ? photos.value : album.value === UNTAGGED ? untagged.value : photos.value.filter((p) => p.album === album.value)));
const message = ref("");
function uploaded(n: number) {
  message.value = n > 1 ? `Загружено фото: ${n}.` : "Фото загружено.";
  void load();
}

function show(p: PhotoRow) {
  open.value = p;
}
</script>

<template>
  <main class="page">
    <h1 class="page-title">Фото</h1>
    <p v-if="auth.demo" class="sub pad">В демо фото не загружаются. Войдите по паролю семьи.</p>
    <template v-else>
      <div class="up-wrap"><PhotoUploader :albums="albumNames" :album="album && album !== UNTAGGED ? album : ''" @done="uploaded" /></div>
      <div v-if="message" class="card" style="margin-top: 10px"><b>{{ message }}</b><button v-if="untagged.length" class="mini-btn" style="margin-left: 8px" @click="(album = UNTAGGED), (view = 'all'), (message = '')">Разложить по альбомам, если хотите</button></div>

      <div class="seg" style="margin-top: 12px">
        <button :class="{ on: view === 'all' }" @click="view = 'all'">Все фото</button>
        <button :class="{ on: view === 'albums' }" @click="view = 'albums'">Альбомы{{ tiles.length ? ` (${tiles.length})` : "" }}</button>
      </div>

      <template v-if="view === 'albums'">
        <input v-if="tiles.length > 6 || albumQuery" v-model="albumQuery" class="input" type="search" placeholder="Найти альбом" autocomplete="off" />
        <div class="album-grid">
          <button v-if="untagged.length && !albumQuery" class="album-tile" @click="openAlbum(UNTAGGED)">
            <span class="album-cover"><img v-if="thumbs[untagged[0].id]" :src="thumbs[untagged[0].id]" alt="" /></span>
            <span class="album-name">Без отметок</span>
            <span class="album-n">{{ untagged.length }} {{ plural(untagged.length, "фото", "фото", "фото") }}</span>
          </button>
          <button v-for="t in tiles" :key="t.name" class="album-tile" @click="openAlbum(t.name)">
            <span class="album-cover"><img v-if="thumbs[t.cover.id]" :src="thumbs[t.cover.id]" alt="" /></span>
            <span class="album-name">{{ t.name || "Без альбома" }}</span>
            <span class="album-n">{{ t.n }} {{ plural(t.n, "фото", "фото", "фото") }}</span>
          </button>
        </div>
        <p v-if="albumQuery && !tiles.length" class="sub pad">Такого альбома нет.</p>
      </template>

      <template v-else>
        <button v-if="album !== null" class="filter-bar" @click="album = null">
          <span>{{ album === UNTAGGED ? "Показаны фото без отметок" : `Альбом: ${albumTitle}` }}</span>
          <span class="filter-x"><Icon name="close" :size="16" />Все фото</span>
        </button>

        <p v-if="loading" class="sub pad">Загружаем…</p>
        <div v-else-if="loadError && !photos.length" class="card" style="margin-top: 12px">
          <p class="err" style="margin: 0 0 10px">Не удалось загрузить фото. Проверьте интернет.</p>
          <button class="btn ghost" @click="load">Повторить</button>
        </div>
        <p v-else-if="!photos.length" class="sub pad">Фото пока нет. Добавьте первое: оно сожмётся само, и его увидит вся семья.</p>
        <div v-else class="photo-grid" style="margin-top: 12px">
          <button v-for="p in shown" :key="p.id" class="photo" :aria-label="p.caption || 'Фото'" @click="show(p)">
            <img v-if="thumbs[p.id]" :src="thumbs[p.id]" alt="" />
            <span v-else class="photo-wait"></span>
          </button>
        </div>
      </template>
    </template>

    <PhotoViewer
      v-if="open"
      :photos="shown"
      :start-id="open.id"
      :albums="albumNames"
      @close="open = null"
      @changed="(p, c) => Object.assign(p, c)"
      @deleted="(id) => (photos = photos.filter((x) => x.id !== id))"
    />
  </main>
</template>
