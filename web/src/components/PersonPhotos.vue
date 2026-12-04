<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import AvatarEditor from "@/components/AvatarEditor.vue";
import Icon from "@/components/Icon.vue";
import PhotoViewer from "@/components/PhotoViewer.vue";
import PhotoUploader from "@/components/PhotoUploader.vue";
import { listPhotos, photoUrl, type PhotoRow } from "@/shared/api";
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
const offline = ref(false);
const thumbs = ref<Record<string, string>>({});
const open = ref<PhotoRow | null>(null);

async function load() {
  if (auth.demo) return;
  try {
    const token = await auth.accessToken();
    photos.value = await listPhotos(token, props.personId);
    for (const p of photos.value) {
      if (thumbs.value[p.id]) continue;
      photoUrl(token, p.thumb_path).then((u) => (thumbs.value = { ...thumbs.value, [p.id]: u })).catch(() => undefined);
    }
    offline.value = false;
  } catch {
    offline.value = true; // keep what is shown; do not claim there are no photos
  }
}
onMounted(load);
onMounted(() => window.addEventListener("rodoslovnaya:refresh", load));
onBeforeUnmount(() => window.removeEventListener("rodoslovnaya:refresh", load));
watch(() => props.personId, () => {
  photos.value = [];
  void load();
});

function show(p: PhotoRow) {
  open.value = p;
}
function whoChanged(p: PhotoRow, c: Partial<PhotoRow>) {
  Object.assign(p, c);
  if (!p.person_ids.includes(props.personId)) photos.value = photos.value.filter((x) => x.id !== p.id);
}
</script>

<template>
  <div v-if="!auth.demo" class="section">
    <div class="section-title">Фотографии</div>
    <p v-if="offline && !photos.length" class="err" style="margin: 0 4px 8px">Не удалось загрузить фото. Потяните страницу вниз, чтобы повторить.</p>
    <p v-else-if="!photos.length" class="faint" style="margin: 0 4px 8px">Фото пока нет. Есть старая фотография? Добавьте: она сожмётся сама.</p>

    <div v-if="photos.length" class="photo-grid">
      <button v-for="p in photos" :key="p.id" class="photo" :aria-label="p.caption || 'Фото'" @click="show(p)">
        <img v-if="thumbs[p.id]" :src="thumbs[p.id]" alt="" />
        <span v-else class="photo-wait"></span>
      </button>
    </div>

    <PhotoUploader :person-id="personId" style="margin-top: 8px" @done="load" />

    <PhotoViewer
      v-if="open"
      :photos="photos"
      :start-id="open.id"
      can-profile
      @close="open = null"
      @changed="(p, c) => whoChanged(p, c)"
      @deleted="(id) => (photos = photos.filter((x) => x.id !== id))"
      @profile="(p) => asProfile(p)"
    />
    <AvatarEditor v-if="editing" :person-id="personId" :initial="editing" @close="editing = null" />
  </div>
</template>
