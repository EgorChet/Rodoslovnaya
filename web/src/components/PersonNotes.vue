<script setup lang="ts">
import LinkText from "@/components/LinkText.vue";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { askConfirm } from "@/shared/confirm";
import { addNote, hideNote, listNotes, type NoteRow } from "@/shared/api";
import { useAuth } from "@/stores/auth";

/** What the family knows about a person: separate notes with author and date, nobody overwrites anybody. */
const props = defineProps<{ personId: string }>();
const auth = useAuth();
const notes = ref<NoteRow[]>([]);
const text = ref("");
const author = ref(auth.actor);
const busy = ref(false);
const error = ref("");

async function load() {
  if (auth.demo) return;
  try {
    notes.value = await listNotes(await auth.accessToken(), props.personId);
  } catch {
    notes.value = [];
  }
}
onMounted(load);
onMounted(() => window.addEventListener("rodoslovnaya:refresh", load));
onBeforeUnmount(() => window.removeEventListener("rodoslovnaya:refresh", load));
watch(() => props.personId, load);

async function add() {
  if (busy.value) return;
  if (!text.value.trim()) return;
  if (!auth.isAdmin && !author.value.trim() && !auth.actor) {
    error.value = "Напишите, как вас зовут";
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    const name = auth.isAdmin ? auth.actorName : author.value.trim() || auth.actor;
    if (!auth.isAdmin) auth.setActor(name);
    await addNote(await auth.accessToken(), { person_id: props.personId, author: name, body: text.value.trim() });
    text.value = "";
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : "Не удалось сохранить";
  } finally {
    busy.value = false;
  }
}
async function hide(n: NoteRow) {
  if (!(await askConfirm("Удалить эту запись?", "Её увидят пропавшей все, кто открывает приложение."))) return;
  try {
    await hideNote(await auth.accessToken(), n.id);
    notes.value = notes.value.filter((x) => x.id !== n.id);
  } catch {
    /* ignore */
  }
}
</script>

<template>
  <div v-if="!auth.demo" class="section">
    <div class="section-title">Записи семьи</div>
    <p v-if="!notes.length" class="faint" style="margin: 0 4px 8px">Пока записей нет. Знаете что-то об этом человеке? Напишите ниже.</p>
    <div v-for="n in notes" :key="n.id" class="card" style="margin-bottom: 8px">
      <div style="white-space: pre-wrap"><LinkText :text="n.body" /></div>
      <div class="faint" style="margin-top: 6px; display: flex; justify-content: space-between; gap: 8px">
        <span>{{ n.author }}, {{ new Date(n.created_at).toLocaleDateString("ru-RU") }}</span>
        <button v-if="auth.isAdmin" style="color: var(--danger); min-height: 32px" @click="hide(n)">Удалить</button>
      </div>
    </div>
    <label v-if="!auth.isAdmin && !auth.actor" class="label">Ваше имя</label>
    <input v-if="!auth.isAdmin && !auth.actor" v-model="author" class="input" autocomplete="name" placeholder="Например: бабушка Галя" />
    <textarea v-model="text" class="textarea" style="margin-top: 8px" placeholder="Например: родился в деревне … / работал на заводе … / свадьба была в …" />
    <p v-if="error" class="err">{{ error }}</p>
    <button class="btn block" style="margin-top: 8px" :disabled="busy || !text.trim()" @click="add">Добавить запись</button>
  </div>
</template>
