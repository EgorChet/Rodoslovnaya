<script setup lang="ts">
import { askConfirm } from "@/shared/confirm";
import { RouterLink } from "vue-router";
import { ref } from "vue";
import { useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import PersonRow from "@/components/PersonRow.vue";
import { parseGedcom } from "@core/gedcom";
import { writeGedcom } from "@core/gedcomWrite";
import type { Tree } from "@core/types";
import { saveTextFile } from "@/shared/api";
import { plural } from "@/shared/format";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

const auth = useAuth();
const tree = useTree();
const router = useRouter();

const THEME_KEY = "rodoslovnaya.theme";
const theme = ref<"auto" | "light" | "dark">(readTheme());
function readTheme() {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch {
    return "auto";
  }
}
function setTheme(v: "auto" | "light" | "dark") {
  theme.value = v;
  applyTheme(v);
  try {
    if (v === "auto") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, v);
  } catch {
    /* ignore */
  }
}
function applyTheme(v: string) {
  if (v === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", v);
}

const message = ref("");

const ZOOM_KEY = "rodoslovnaya.zoom";
const zoom = ref(readZoom());
function readZoom(): string {
  try {
    return localStorage.getItem(ZOOM_KEY) ?? "1";
  } catch {
    return "1";
  }
}
function setZoom(v: string) {
  zoom.value = v;
  document.documentElement.style.setProperty("--ui-zoom", v);
  try {
    localStorage.setItem(ZOOM_KEY, v);
  } catch {
    /* ignore */
  }
}
function exportGedcom() {
  if (!tree.tree) return;
  saveTextFile("rodoslovnaya.ged", writeGedcom(tree.tree));
  message.value = "Файл сохранён.";
}
const pending = ref<Tree | null>(null);
const uploading = ref(false);
async function pickFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = "";
  if (!f) return;
  message.value = "";
  try {
    const t = parseGedcom(new TextDecoder("utf-8").decode(await f.arrayBuffer()), new Date());
    if (!Object.keys(t.persons).length) throw new Error("В файле нет людей. Нужен файл GEDCOM (.ged).");
    pending.value = t;
  } catch (err) {
    message.value = err instanceof Error ? err.message : "Не удалось прочитать файл";
  }
}
async function confirmUpload() {
  if (!pending.value) return;
  uploading.value = true;
  try {
    const keep = tree.tree?.rootId;
    pending.value.rootId = keep && pending.value.persons[keep] ? keep : undefined;
    await tree.replaceAll(pending.value);
    message.value = `Загружено: ${Object.keys(pending.value.persons).length} ${plural(Object.keys(pending.value.persons).length, "человек", "человека", "человек")}.`;
    pending.value = null;
  } catch (err) {
    message.value = err instanceof Error ? err.message : "Не удалось сохранить";
  } finally {
    uploading.value = false;
  }
}

const MENU = [
  { to: "/quiz", icon: "check", title: "Заполним древо", text: "Короткие вопросы о родных. Не знаете, пропустите" },
  { to: "/relation", icon: "relation", title: "Кто кем приходится", text: "Выберите двух людей, и узнаете родство" },
  { to: "/stats", icon: "chart", title: "Древо в цифрах", text: "Сколько людей, фамилии, места, долгожители" },
  { to: "/history", icon: "clock", title: "История изменений", text: "Кто и что менял в древе" },
  { to: "/help", icon: "help", title: "Как пользоваться", text: "Короткая инструкция для всей семьи" },
];
function changeMe() {
  tree.setMe(null);
  try {
    localStorage.removeItem("rodoslovnaya.me.skipped");
  } catch {
    /* ignore */
  }
  void router.push("/who");
}
const build = typeof __APP_BUILD_ID__ === "string" ? __APP_BUILD_ID__.slice(0, 7) : "";
async function confirmLogout() {
  if (await askConfirm("Выйти из приложения?", "Чтобы войти снова, понадобится пароль.", "Да, выйти")) logout();
}
function logout() {
  auth.logout();
  void router.replace("/login");
}
</script>

<template>
  <main class="page narrow">
    <h1 class="page-title">Ещё</h1>

    <div class="section-title" style="margin-top: 8px">Вы в древе</div>
    <PersonRow v-if="tree.rootId" :id="tree.rootId" />
    <button v-if="!auth.isBranch" class="btn ghost block" style="margin-top: 8px" @click="changeMe"><Icon name="user" :size="20" />Выбрать другого человека</button>

    <div class="section-title">Семья</div>
    <RouterLink v-for="m in MENU" :key="m.to" :to="m.to" class="row menu">
      <span class="menu-ico"><Icon :name="m.icon" :size="22" /></span>
      <span class="main"><span class="name">{{ m.title }}</span><span class="meta">{{ m.text }}</span></span>
      <span class="chev"><Icon name="chevron" :size="18" /></span>
    </RouterLink>

    <div class="section-title">Размер текста</div>
    <div class="seg">
      <button :class="{ on: zoom === '1' }" @click="setZoom('1')">Обычный</button>
      <button :class="{ on: zoom === '1.18' }" @click="setZoom('1.18')">Крупный</button>
      <button :class="{ on: zoom === '1.4' }" @click="setZoom('1.4')">Очень крупный</button>
    </div>

    <div class="section-title">Оформление</div>
    <div class="seg">
      <button :class="{ on: theme === 'auto' }" @click="setTheme('auto')">Как в системе</button>
      <button :class="{ on: theme === 'light' }" @click="setTheme('light')">Светлая</button>
      <button :class="{ on: theme === 'dark' }" @click="setTheme('dark')">Тёмная</button>
    </div>

    <template v-if="!auth.isBranch">
      <div class="section-title">Копия древа</div>
      <button class="row menu" style="width: 100%; text-align: left" @click="exportGedcom">
        <span class="menu-ico"><Icon name="download" :size="22" /></span>
        <span class="main"><span class="name">Сохранить копию древа</span><span class="meta">Файл GEDCOM: для резервной копии или других программ</span></span>
      </button>
      <p v-if="message" class="faint" style="margin: 8px 4px 0">{{ message }}</p>
    </template>

    <template v-if="auth.isAdmin">
      <div class="section-title">Для администратора</div>
      <label class="row menu" style="cursor: pointer; margin-top: 8px">
        <span class="menu-ico"><Icon name="plus" :size="22" /></span>
        <span class="main"><span class="name">Загрузить древо из файла</span><span class="meta">Осторожно: заменит всё текущее древо</span></span>
        <input type="file" accept=".ged,.gedcom,text/plain" hidden @change="pickFile" />
      </label>
      <div v-if="pending" class="card" style="margin-top: 8px">
        <p style="margin: 0 0 10px">В файле {{ Object.keys(pending.persons).length }} {{ plural(Object.keys(pending.persons).length, "человек", "человека", "человек") }}. Заменить ими текущее дерево?</p>
        <div style="display: flex; gap: 8px">
          <button class="btn danger" style="flex: 1" :disabled="uploading" @click="confirmUpload">{{ uploading ? "Загружаем…" : "Да, заменить" }}</button>
          <button class="btn ghost" :disabled="uploading" @click="pending = null">Отмена</button>
        </div>
      </div>
    </template>

    <div class="section-title">Аккаунт</div>
    <p class="sub" style="margin: 0 4px 10px">{{ auth.demo ? "Демо-режим" : auth.isAdmin ? "Вы вошли как администратор" : auth.isBranch ? "Вы вошли как Сергей: можно править ветку Анны Митрофановны и её потомков" : "Вы вошли как участник семьи" }}</p>
    <button class="btn danger block" @click="confirmLogout"><Icon name="logout" :size="20" />Выйти</button>
    <p class="faint" style="margin: 18px 4px 0; text-align: center; font-size: 12px">Версия приложения: {{ build }}</p>
  </main>
</template>
