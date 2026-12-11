<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import Icon from "@/components/Icon.vue";
import { listPhotos, photoUrl, uploadPhotoFile, type PhotoRow } from "@/shared/api";
import { askConfirm } from "@/shared/confirm";
import { beginBusy, endBusy } from "@/shared/busy";
import { shrink } from "@/shared/image";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

/**
 * Profile photo: pick a picture (from this person's photos or a new one), drag it and zoom inside the circle,
 * save. The result is a small square JPEG that becomes the person's avatar.
 */
const props = defineProps<{ personId: string; initial?: PhotoRow }>();
const emit = defineEmits<{ close: []; done: [string] }>();
const auth = useAuth();
const tree = useTree();

const show = ref(true);
const step = ref<"choose" | "crop">("choose");
const gallery = ref<PhotoRow[]>([]);
const thumbs = ref<Record<string, string>>({});
const fileInput = ref<HTMLInputElement | null>(null);
const busy = ref(false);
const error = ref("");

// crop state
const box = ref<HTMLElement | null>(null);
const img = ref<HTMLImageElement | null>(null);
const src = ref("");
const nat = ref({ w: 1, h: 1 });
const C = ref(300);
const zoom = ref(1);
const pos = ref({ x: 0, y: 0 });

const cover = computed(() => Math.max(C.value / nat.value.w, C.value / nat.value.h));
const contain = computed(() => Math.min(C.value / nat.value.w, C.value / nat.value.h));
/** Zoom 1 = photo fills the square; the smallest zoom shows the whole photo. */
const zoomMin = computed(() => contain.value / cover.value);
const scale = computed(() => cover.value * zoom.value);
const w = computed(() => nat.value.w * scale.value);
const h = computed(() => nat.value.h * scale.value);
const hasAvatar = computed(() => Boolean(tree.person(props.personId)?.avatar));

function clamp() {
  const fit = (p: number, size: number) => (size <= C.value ? (C.value - size) / 2 : Math.min(0, Math.max(C.value - size, p)));
  pos.value = { x: fit(pos.value.x, w.value), y: fit(pos.value.y, h.value) };
}
function setZoom(z: number) {
  const z0 = scale.value;
  const cx = (C.value / 2 - pos.value.x) / z0;
  const cy = (C.value / 2 - pos.value.y) / z0;
  zoom.value = Math.min(4, Math.max(zoomMin.value, z));
  pos.value = { x: C.value / 2 - cx * scale.value, y: C.value / 2 - cy * scale.value };
  clamp();
}

async function startCrop(url: string) {
  error.value = "";
  step.value = "crop";
  src.value = url;
  const el = new Image();
  el.src = url;
  await el.decode();
  nat.value = { w: el.naturalWidth, h: el.naturalHeight };
  await nextTick();
  C.value = box.value?.clientWidth ?? 300;
  zoom.value = zoomMin.value;
  pos.value = { x: (C.value - w.value) / 2, y: (C.value - h.value) / 2 };
}

onMounted(async () => {
  if (props.initial) {
    try {
      await startCrop(await photoUrl(await auth.accessToken(), props.initial.path));
    } catch {
      error.value = "Не удалось открыть фото";
      step.value = "choose";
    }
  }
  try {
    const token = await auth.accessToken();
    gallery.value = await listPhotos(token, props.personId);
    for (const p of gallery.value) photoUrl(token, p.thumb_path).then((u) => (thumbs.value = { ...thumbs.value, [p.id]: u })).catch(() => undefined);
  } catch {
    gallery.value = [];
  }
});

async function pickFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = "";
  if (!f) return;
  try {
    const blob = await shrink(f, 1600, 0.9);
    await startCrop(URL.createObjectURL(blob));
  } catch {
    error.value = "Не удалось открыть фото. Выберите картинку.";
  }
}
async function pickGallery(p: PhotoRow) {
  try {
    await startCrop(await photoUrl(await auth.accessToken(), p.path));
  } catch {
    error.value = "Не удалось открыть фото";
  }
}

// --- gestures: one finger moves, two fingers zoom, wheel/slider zoom ---
const pointers = new Map<number, { x: number; y: number }>();
let pinch = 0;
function down(e: PointerEvent) {
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  pinch = pointers.size === 2 ? dist() : 0;
}
function dist() {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function move(e: PointerEvent) {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  if (pointers.size === 1) {
    pos.value = { x: pos.value.x + e.clientX - prev.x, y: pos.value.y + e.clientY - prev.y };
    clamp();
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2 && pinch) {
    const d = dist();
    setZoom(zoom.value * (d / pinch));
    pinch = d;
  }
}
function up(e: PointerEvent) {
  pointers.delete(e.pointerId);
  pinch = 0;
}
function wheel(e: WheelEvent) {
  e.preventDefault();
  setZoom(zoom.value * (e.deltaY < 0 ? 1.08 : 0.93));
}

function close() {
  show.value = false;
  setTimeout(() => emit("close"), 300);
}

async function save() {
  if (busy.value || !img.value) return;
  busy.value = true;
  beginBusy();
  error.value = "";
  try {
    const out = 720;
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Не удалось обработать фото");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, out, out);
    const k = out / C.value;
    ctx.drawImage(img.value, pos.value.x * k, pos.value.y * k, w.value * k, h.value * k);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.86));
    if (!blob) throw new Error("Не удалось сохранить фото");
    const path = `p/${crypto.randomUUID()}-a.jpg`;
    await uploadPhotoFile(await auth.accessToken(), path, blob);
    await tree.patch(props.personId, { avatar: path });
    emit("done", "Фото профиля сохранено");
    close();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось сохранить";
  } finally {
    busy.value = false;
    endBusy();
  }
}
async function removeAvatar() {
  if (!(await askConfirm("Убрать фото профиля?", "Останется кружок с инициалами. Само фото в разделе «Фото» не пропадёт.", "Да, убрать"))) return;
  busy.value = true;
  try {
    await tree.patch(props.personId, { avatar: "" });
    emit("done", "Фото профиля убрано");
    close();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось убрать";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
  <Transition name="sheet" appear>
    <div v-if="show" class="sheet-back" @click.self="close">
      <div class="sheet">
        <div class="sheet-grab"></div>
        <h2>Фото профиля</h2>

        <template v-if="step === 'choose'">
          <p class="sub" style="margin: 0 0 10px">Это круглое фото человека в списках и на его странице.</p>
          <input ref="fileInput" type="file" accept="image/*" hidden @change="pickFile" />
          <button class="btn block" @click="fileInput?.click()"><Icon name="camera" :size="20" />Выбрать или снять новое фото</button>
          <template v-if="gallery.length">
            <div class="section-title">Или взять из фото этого человека</div>
            <div class="photo-grid">
              <button v-for="p in gallery" :key="p.id" class="photo" @click="pickGallery(p)">
                <img v-if="thumbs[p.id]" :src="thumbs[p.id]" alt="" />
                <span v-else class="photo-wait"></span>
              </button>
            </div>
          </template>
          <button v-if="hasAvatar" class="btn danger block" style="margin-top: 14px" :disabled="busy" @click="removeAvatar">Убрать фото профиля</button>
          <p v-if="error" class="err">{{ error }}</p>
          <button class="btn ghost block" style="margin-top: 14px" @click="close">Закрыть</button>
        </template>

        <template v-else>
          <p class="sub" style="margin: 0">Двигайте фото пальцем. Приближайте двумя пальцами или ползунком.</p>
          <div ref="box" class="crop" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @wheel="wheel">
            <img ref="img" :src="src" alt="" draggable="false" :style="{ width: w + 'px', height: h + 'px', transform: `translate(${pos.x}px, ${pos.y}px)` }" />
          </div>
          <input class="zoom" type="range" :min="zoomMin" max="4" step="0.01" :value="zoom" aria-label="Приблизить" @input="setZoom(Number(($event.target as HTMLInputElement).value))" />
          <p v-if="error" class="err">{{ error }}</p>
          <div style="display: flex; gap: 10px; margin-top: 14px">
            <button class="btn ghost" style="flex: 1" :disabled="busy" @click="step = 'choose'">Назад</button>
            <button class="btn" style="flex: 2" :disabled="busy" @click="save">{{ busy ? "Сохраняем…" : "Сохранить" }}</button>
          </div>
        </template>
      </div>
    </div>
  </Transition>
  </Teleport>
</template>

<style scoped>
.crop { position: relative; width: min(100%, 340px); aspect-ratio: 1; margin: 12px auto 8px; overflow: hidden; border-radius: 16px; background: #fff; touch-action: none; cursor: grab; user-select: none; }
.crop img { position: absolute; left: 0; top: 0; max-width: none; transform-origin: 0 0; pointer-events: none; }
.crop::after { content: ""; position: absolute; inset: 0; border-radius: 50%; box-shadow: 0 0 0 999px rgba(0, 0, 0, 0.55); border: 2px solid #fff; pointer-events: none; }
.zoom { width: min(100%, 340px); display: block; margin: 8px auto 0; accent-color: var(--accent); height: 40px; }
</style>
