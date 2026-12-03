<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import AvatarEditor from "@/components/AvatarEditor.vue";
import Icon from "@/components/Icon.vue";
import PhotoWho from "@/components/PhotoWho.vue";
import PhotoUploader from "@/components/PhotoUploader.vue";
import { askConfirm } from "@/shared/confirm";
import { hidePhoto, listPhotos, photoUrl, type PhotoRow } from "@/shared/api";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/** Family photos of a person. Each photo is shrunk on the phone, then stored in the private bucket. */
const props = defineProps<{ personId: string }>();
const auth = useAuth();
const tree = useTree();
const editing = ref<PhotoRow | null>(null);
function asProfile(p: PhotoRow) {
  open.value = null;
  editing.value = p;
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
function whoChanged(p: PhotoRow, c: Partial<PhotoRow>) {
  Object.assign(p, c);
  if (!p.person_ids.includes(props.personId)) {
    photos.value = photos.value.filter((x) => x.id !== p.id);
    open.value = null;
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
            <div class="faint">{{ [open.year, open.place, open.album, open.author].filter(Boolean).join(" · ") }}</div>
            <PhotoWho :photo="open" @changed="(c) => whoChanged(open!, c)" />
          </div>
          <div style="display: flex; gap: 8px; margin-top: 8px">
            <button class="btn ghost" style="flex: 1" @click="open = null">Закрыть</button>
            <button class="btn" style="flex: 2" @click="asProfile(open)"><Icon name="camera" :size="18" />Сделать фото профиля</button>
            </div>
          <button v-if="canDelete(open)" class="btn danger block" style="margin-top: 8px" @click="hide(open)">Удалить фото</button>
        </div>
      </div>
    </Transition>
    <AvatarEditor v-if="editing" :person-id="personId" :initial="editing" @close="editing = null" />
  </div>
</template>
