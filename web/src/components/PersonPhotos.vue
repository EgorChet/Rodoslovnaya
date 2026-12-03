<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import PhotoUploader from "@/components/PhotoUploader.vue";
import { hidePhoto, listPhotos, photoUrl, type PhotoRow } from "@/shared/api";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/** Family photos of a person. Each photo is shrunk on the phone, then stored in the private bucket. */
const props = defineProps<{ personId: string }>();
const auth = useAuth();
const tree = useTree();
const made = ref("");
const isMain = (p: PhotoRow) => tree.person(props.personId)?.avatar === p.thumb_path;
async function makeMain(p: PhotoRow) {
  try {
    const remove = isMain(p);
    await tree.patch(props.personId, { avatar: remove ? "" : p.thumb_path });
    made.value = remove ? "Главное фото убрано" : "Главное фото выбрано";
    setTimeout(() => (made.value = ""), 2500);
  } catch (e) {
    made.value = e instanceof Error ? e.message : "Не удалось";
  }
}

const photos = ref<PhotoRow[]>([]);
const thumbs = ref<Record<string, string>>({});
const open = ref<PhotoRow | null>(null);
const openUrl = ref("");

async function load() {
  if (auth.demo) return;
  try {
    const token = await auth.accessToken();
    photos.value = await listPhotos(token, props.personId);
    for (const p of photos.value) {
      if (thumbs.value[p.id]) continue;
      photoUrl(token, p.thumb_path).then((u) => (thumbs.value = { ...thumbs.value, [p.id]: u })).catch(() => undefined);
    }
  } catch {
    photos.value = [];
  }
}
onMounted(load);
watch(() => props.personId, () => {
  photos.value = [];
  void load();
});

async function show(p: PhotoRow) {
  open.value = p;
  openUrl.value = thumbs.value[p.id] ?? "";
  try {
    openUrl.value = await photoUrl(await auth.accessToken(), p.path);
  } catch {
    /* keep the small one */
  }
}
async function hide(p: PhotoRow) {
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
  <div v-if="!auth.demo" class="section">
    <div class="section-title">Фотографии</div>
    <p v-if="!photos.length" class="faint" style="margin: 0 4px 8px">Фото пока нет. Есть старая фотография? Добавьте: она сожмётся сама.</p>

    <div v-if="photos.length" class="photo-grid">
      <button v-for="p in photos" :key="p.id" class="photo" :aria-label="p.caption || 'Фото'" @click="show(p)">
        <img v-if="thumbs[p.id]" :src="thumbs[p.id]" alt="" />
        <span v-else class="photo-wait"></span>
      </button>
    </div>

    <PhotoUploader :person-id="personId" style="margin-top: 8px" @done="load" />

    <Transition name="sheet" appear>
      <div v-if="open" class="lightbox" @click.self="open = null">
        <div class="lightbox-inner">
          <img :src="openUrl" :alt="open.caption" />
          <div class="lightbox-cap">
            <div v-if="open.caption" style="font-size: 17px">{{ open.caption }}</div>
            <div class="faint">{{ [open.year, open.author].filter(Boolean).join(" · ") }}</div>
            <div v-if="made" style="margin-top: 6px; font-weight: 600">{{ made }}</div>
          </div>
          <div style="display: flex; gap: 8px; margin-top: 8px">
            <button class="btn ghost" style="flex: 1" @click="open = null">Закрыть</button>
            <button class="btn" style="flex: 2" @click="makeMain(open)">{{ isMain(open) ? "Убрать главное фото" : "Сделать главным фото" }}</button>
            <button v-if="auth.isAdmin" class="btn danger" style="flex: 1" @click="hide(open)">Скрыть</button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>
