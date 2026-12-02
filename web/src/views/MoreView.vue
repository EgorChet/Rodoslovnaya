<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import PersonRow from "@/components/PersonRow.vue";
import { download } from "@/shared/api";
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

const busy = ref(false);
const message = ref("");
async function exportGedcom() {
  if (!auth.token) return;
  busy.value = true;
  message.value = "";
  try {
    await download("/api/export.ged", auth.token, "rodoslovnaya.ged");
    message.value = "Файл сохранён.";
  } catch (e) {
    message.value = e instanceof Error ? e.message : "Не удалось скачать";
  } finally {
    busy.value = false;
  }
}
function changeMe() {
  tree.setMe(null);
  try {
    localStorage.removeItem("rodoslovnaya.me.skipped");
  } catch {
    /* ignore */
  }
  void router.push("/who");
}
function logout() {
  auth.logout();
  void router.replace("/login");
}
</script>

<template>
  <main class="page">
    <h1 class="page-title">Ещё</h1>

    <div class="section-title" style="margin-top: 8px">Вы в древе</div>
    <PersonRow v-if="tree.rootId" :id="tree.rootId" />
    <button class="btn ghost block" style="margin-top: 8px" @click="changeMe"><Icon name="user" :size="20" />Выбрать другого человека</button>

    <div class="section-title">Оформление</div>
    <div class="seg">
      <button :class="{ on: theme === 'auto' }" @click="setTheme('auto')">Как в системе</button>
      <button :class="{ on: theme === 'light' }" @click="setTheme('light')">Светлая</button>
      <button :class="{ on: theme === 'dark' }" @click="setTheme('dark')">Тёмная</button>
    </div>

    <template v-if="auth.isAdmin">
      <div class="section-title">Данные</div>
      <button class="btn ghost block" :disabled="busy" @click="exportGedcom"><Icon name="download" :size="20" />Скачать GEDCOM</button>
      <p v-if="message" class="faint" style="margin: 8px 4px 0">{{ message }}</p>
      <button class="btn ghost block" style="margin-top: 8px" @click="tree.load()">Обновить из базы</button>
    </template>

    <div class="section-title">Аккаунт</div>
    <p class="sub" style="margin: 0 4px 10px">{{ auth.demo ? "Демо-режим" : auth.isAdmin ? "Вы вошли как администратор" : "Вы вошли как участник семьи" }}</p>
    <button class="btn danger block" @click="logout"><Icon name="logout" :size="20" />Выйти</button>
  </main>
</template>
