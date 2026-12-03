<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Icon from "@/components/Icon.vue";
import PhotoWho from "@/components/PhotoWho.vue";
import { hidePhoto, photoUrl, type PhotoRow } from "@/shared/api";
import { askConfirm } from "@/shared/confirm";
import { useAuth } from "@/stores/auth";

/** Full-screen gallery: swipe or use the arrows to go through the photos; edit, delete and set as profile photo. */
const props = defineProps<{ photos: PhotoRow[]; startId: string; albums?: string[]; canProfile?: boolean }>();
const emit = defineEmits<{ close: []; changed: [PhotoRow, Partial<PhotoRow>]; deleted: [string]; profile: [PhotoRow] }>();
const auth = useAuth();

const index = ref(Math.max(0, props.photos.findIndex((p) => p.id === props.startId)));
const cur = computed(() => props.photos[index.value]);
const urls = ref<Record<string, string>>({});
const busy = ref(false);
const editing = ref(false);

async function ensure(p: PhotoRow | undefined, small = false) {
  if (!p || urls.value[p.id + (small ? "t" : "")]) return;
  try {
    const u = await photoUrl(await auth.accessToken(), small ? p.thumb_path : p.path);
    urls.value = { ...urls.value, [p.id + (small ? "t" : "")]: u };
  } catch {
    /* shown without the picture */
  }
}
watch(
  index,
  () => {
    void ensure(cur.value, true);
    void ensure(cur.value);
    void ensure(props.photos[index.value + 1]);
    void ensure(props.photos[index.value - 1]);
  },
  { immediate: true },
);
const src = computed(() => (cur.value ? urls.value[cur.value.id] ?? urls.value[cur.value.id + "t"] ?? "" : ""));

const urlOf = (p: PhotoRow | undefined) => (p ? urls.value[p.id] ?? urls.value[p.id + "t"] ?? "" : "");
const prev = computed(() => props.photos[index.value - 1]);
const next = computed(() => props.photos[index.value + 1]);

// the strip of three slides follows the finger, then glides to the neighbour
const dragX = ref(0);
const settling = ref(false);
function go(d: number) {
  const n = index.value + d;
  if (n < 0 || n >= props.photos.length || settling.value) return;
  const w = stage.value?.clientWidth ?? 360;
  settling.value = true;
  dragX.value = -d * w;
  setTimeout(() => {
    settling.value = false; // switch off the glide, then swap the slides without a visible jump
    index.value = n;
    dragX.value = 0;
  }, 260);
}
function key(e: KeyboardEvent) {
  if ((e.target as HTMLElement)?.tagName === "INPUT") return;
  if (e.key === "ArrowRight") go(1);
  else if (e.key === "ArrowLeft") go(-1);
  else if (e.key === "Escape") emit("close");
}
onMounted(() => window.addEventListener("keydown", key));
onBeforeUnmount(() => window.removeEventListener("keydown", key));

// --- zoom and gestures: pinch / wheel / double tap / buttons to zoom, drag to move when zoomed, swipe to change photo ---
const stage = ref<HTMLElement | null>(null);
const zoom = ref(1);
const tx = ref(0);
const ty = ref(0);
const MAX = 5;
const pointers = new Map<number, { x: number; y: number }>();
let pinchDist = 0;
let start = { x: 0, y: 0, t: 0 };
let moved = 0;
let lastTap = 0;

function clamp() {
  const w = stage.value?.clientWidth ?? 0;
  const h = stage.value?.clientHeight ?? 0;
  const mx = (w * (zoom.value - 1)) / 2;
  const my = (h * (zoom.value - 1)) / 2;
  tx.value = Math.min(mx, Math.max(-mx, tx.value));
  ty.value = Math.min(my, Math.max(-my, ty.value));
}
function setZoom(z: number) {
  zoom.value = Math.min(MAX, Math.max(1, z));
  if (zoom.value === 1) {
    tx.value = 0;
    ty.value = 0;
  }
  clamp();
}
function dist() {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function down(e: PointerEvent) {
  try {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  } catch {
    /* no live pointer: keep going */
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    start = { x: e.clientX, y: e.clientY, t: Date.now() };
    moved = 0;
  }
  pinchDist = pointers.size === 2 ? dist() : 0;
}
function move(e: PointerEvent) {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  if (pointers.size === 1 && zoom.value > 1) {
    tx.value += e.clientX - prev.x;
    ty.value += e.clientY - prev.y;
    clamp();
  } else if (pointers.size === 1 && zoom.value === 1 && !settling.value) {
    let dx = e.clientX - start.x;
    const edge = (dx > 0 && index.value === 0) || (dx < 0 && index.value === props.photos.length - 1);
    if (edge) dx *= 0.3; // a little resistance at the first and last photo
    if (Math.abs(dx) > 6) dragX.value = dx;
  }
  moved = Math.max(moved, Math.hypot(e.clientX - start.x, e.clientY - start.y));
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2 && pinchDist) {
    const d = dist();
    setZoom(zoom.value * (d / pinchDist));
    pinchDist = d;
  }
}
function up(e: PointerEvent) {
  const wasSingle = pointers.size === 1;
  pointers.delete(e.pointerId);
  pinchDist = 0;
  if (!wasSingle) return;
  const dx = e.clientX - start.x;
  if (zoom.value === 1 && dragX.value !== 0) {
    const fast = Math.abs(dx) / Math.max(1, Date.now() - start.t) > 0.5;
    const w = stage.value?.clientWidth ?? 360;
    if ((Math.abs(dx) > w * 0.25 || (fast && Math.abs(dx) > 30)) && Math.abs(dx) > Math.abs(e.clientY - start.y)) {
      go(dx < 0 ? 1 : -1);
    } else {
      settling.value = true;
      dragX.value = 0;
      setTimeout(() => (settling.value = false), 260);
    }
    return;
  }
  if (moved < 10 && Date.now() - start.t < 300) {
    // a tap; two quick taps zoom in or back out
    if (Date.now() - lastTap < 320) {
      setZoom(zoom.value > 1 ? 1 : 2.5);
      lastTap = 0;
    } else lastTap = Date.now();
  }
}
function wheel(e: WheelEvent) {
  e.preventDefault();
  setZoom(zoom.value * (e.deltaY < 0 ? 1.15 : 0.87));
}
watch(index, () => {
  setZoom(1);
  editing.value = false;
});

/** Who is probably on this photo: people from the photo before it, then the people most often marked in the same album. */
const suggest = computed(() => {
  const c = cur.value;
  if (!c) return [];
  const out: string[] = [];
  const push = (ids: string[]) => ids.forEach((id) => !out.includes(id) && out.push(id));
  push(props.photos[index.value - 1]?.person_ids ?? []);
  push(props.photos[index.value + 1]?.person_ids ?? []);
  const count = new Map<string, number>();
  for (const p of props.photos) if (p.id !== c.id && p.album === c.album) for (const id of p.person_ids) count.set(id, (count.get(id) ?? 0) + 1);
  push([...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id));
  return out;
});
const canDelete = computed(() => !!cur.value && (auth.isAdmin || cur.value.author === auth.actorName));
async function remove() {
  const p = cur.value;
  if (!p || busy.value) return;
  if (!(await askConfirm("Удалить это фото?", "Оно пропадёт у всех. Вернуть сможет только администратор."))) return;
  busy.value = true;
  try {
    await hidePhoto(await auth.accessToken(), p.id);
    const last = props.photos.length <= 1;
    if (index.value >= props.photos.length - 1) index.value = Math.max(0, index.value - 1);
    emit("deleted", p.id);
    if (last) emit("close");
  } catch {
    /* ignore */
  } finally {
    busy.value = false;
  }
}
// if the list shrinks (photo removed elsewhere), keep the index valid
watch(
  () => props.photos.length,
  (n) => {
    if (!n) emit("close");
    else if (index.value >= n) index.value = n - 1;
  },
);
</script>

<template>
  <Transition name="sheet" appear>
    <div v-if="cur" class="viewer" :class="{ editing }" role="dialog" aria-modal="true">
      <div class="viewer-top">
        <button class="viewer-x" aria-label="Закрыть" @click="emit('close')"><Icon name="close" :size="22" /></button>
        <span class="viewer-count">{{ index + 1 }} из {{ photos.length }}</span>
        <span style="width: 44px"></span>
      </div>

      <div ref="stage" class="viewer-stage" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @wheel="wheel" @dblclick.prevent>
        <div class="strip" :class="{ settling }" :style="{ transform: `translateX(${dragX}px)` }">
          <div v-if="prev" class="slide" style="left: -100%"><img v-if="urlOf(prev)" :src="urlOf(prev)" alt="" draggable="false" /></div>
          <div class="slide" style="left: 0">
            <img v-if="src" :src="src" :alt="cur.caption" draggable="false" :style="{ transform: `translate(${tx}px, ${ty}px) scale(${zoom})` }" />
            <span v-else class="photo-wait" style="width: 100%; height: 100%"></span>
          </div>
          <div v-if="next" class="slide" style="left: 100%"><img v-if="urlOf(next)" :src="urlOf(next)" alt="" draggable="false" /></div>
        </div>
        <div v-if="!editing" class="viewer-zoom" @pointerdown.stop @pointerup.stop>
          <button aria-label="Приблизить" :disabled="zoom >= MAX" @click.stop="setZoom(zoom * 1.6)">＋</button>
          <button aria-label="Отдалить" :disabled="zoom <= 1" @click.stop="setZoom(zoom / 1.6)">－</button>
        </div>
        <button v-if="index > 0 && zoom === 1 && !editing" class="viewer-arrow left" aria-label="Предыдущее фото" @pointerdown.stop @pointerup.stop @click.stop="go(-1)"><Icon name="back" :size="26" /></button>
        <button v-if="index < photos.length - 1 && zoom === 1 && !editing" class="viewer-arrow right" aria-label="Следующее фото" @pointerdown.stop @pointerup.stop @click.stop="go(1)"><Icon name="chevron" :size="26" /></button>
      </div>

      <div class="viewer-info">
        <div v-if="cur.caption" style="font-size: 17px; color: #fff">{{ cur.caption }}</div>
        <div class="faint" style="color: #cfc8ba">{{ [cur.year, cur.place, cur.album, cur.author].filter(Boolean).join(" · ") }}</div>
        <PhotoWho v-model:editing="editing" :photo="cur" :albums="albums" :suggest="suggest" @changed="(c) => emit('changed', cur!, c)" />
      </div>
      <div v-if="!editing" class="viewer-bar">
        <button @click="editing = true"><Icon name="edit" :size="24" /><span>Отметить</span></button>
        <button v-if="canProfile" @click="emit('profile', cur)"><Icon name="camera" :size="24" /><span>Фото профиля</span></button>
        <button v-if="canDelete" class="danger" :disabled="busy" @click="remove"><Icon name="trash" :size="24" /><span>Удалить</span></button>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.viewer { position: fixed; inset: 0; z-index: 100; background: #0b0a09; display: flex; flex-direction: column; padding: max(10px, env(safe-area-inset-top)) 12px max(10px, env(safe-area-inset-bottom)); }
.viewer-top { display: flex; align-items: center; justify-content: space-between; color: #fff; min-height: 48px; flex: none; }
.viewer-count { font-weight: 600; }
.viewer-x { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: rgba(255, 255, 255, 0.16); color: #fff; }
.viewer-stage { position: relative; flex: 1 1 0; min-height: 200px; overflow: hidden; display: grid; place-items: center; touch-action: none; user-select: none; }
.strip { position: absolute; inset: 0; will-change: transform; }
.strip.settling { transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.slide { position: absolute; top: 0; width: 100%; height: 100%; }
.slide img { transform-origin: center; position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; border-radius: 8px; }
.viewer-zoom { position: absolute; right: 6px; bottom: 6px; display: flex; flex-direction: column; gap: 6px; z-index: 2; }
.viewer-zoom button { width: 44px; height: 44px; border-radius: 50%; background: rgba(0, 0, 0, 0.6); color: #fff; font-size: 22px; border: 1px solid rgba(255, 255, 255, 0.3); display: grid; place-items: center; }
.viewer-zoom button:disabled { opacity: 0.35; }
.viewer-arrow { position: absolute; top: 50%; transform: translateY(-50%); width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; background: rgba(0, 0, 0, 0.55); color: #fff; border: 1px solid rgba(255, 255, 255, 0.3); }
.viewer-arrow.left { left: 4px; }
.viewer-arrow.right { right: 4px; }
.viewer-info { flex: none; max-height: 46dvh; overflow: auto; padding-top: 10px; max-width: 720px; width: 100%; margin: 0 auto; }
.viewer.editing .viewer-stage { flex: 0 0 110px; min-height: 0; }
.viewer.editing .viewer-info { flex: 1 1 auto; max-height: none; }
.viewer-bar { flex: none; display: flex; justify-content: space-around; gap: 4px; padding-top: 6px; border-top: 1px solid rgba(255, 255, 255, 0.14); margin-top: 6px; }
.viewer-bar button { display: grid; justify-items: center; gap: 3px; min-width: 72px; min-height: 56px; padding: 6px 10px; border-radius: 12px; color: #fff; font-size: 12px; font-weight: 600; }
.viewer-bar button.danger { color: #ff8a7a; }
.viewer-bar button:disabled { opacity: 0.4; }
</style>
