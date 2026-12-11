<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import Logo from "@/components/Logo.vue";
import InstallCard from "@/components/InstallCard.vue";
import { useAuth } from "@/stores/auth";

const auth = useAuth();
const router = useRouter();
const password = ref("");
const visible = ref(false);
const busy = ref(false);
const error = ref("");

async function submit() {
  if (!password.value || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await auth.login(password.value);
    await router.replace("/");
  } catch (e) {
    error.value = (e as { status?: number }).status === 401 ? "Неверный пароль" : e instanceof Error ? e.message : "Ошибка входа";
  } finally {
    busy.value = false;
  }
}

function demo() {
  auth.startDemo();
  void router.replace("/");
}
</script>

<template>
  <main class="page login-in" style="display: grid; min-height: calc(100dvh / var(--ui-zoom, 1)); align-content: center; gap: 22px">
    <div>
      <Logo :size="72" style="margin-bottom: 18px" />
      <h1 class="page-title" style="margin: 0 0 6px; font-size: 34px">Родословная</h1>
      <p class="sub">Семейный архив. Введите пароль, который вам дали.</p>
    </div>
    <form @submit.prevent="submit">
      <label class="label" for="pw" style="margin-top: 0">Пароль</label>
      <div class="pw-wrap">
        <input id="pw" v-model="password" class="input" :type="visible ? 'text' : 'password'" autocomplete="current-password" enterkeyhint="go" />
        <button type="button" class="pw-eye" :aria-pressed="visible" @click="visible = !visible">{{ visible ? "Скрыть" : "Показать" }}</button>
      </div>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <button class="btn block" style="margin-top: 14px" :disabled="busy || !password">{{ busy ? "Входим…" : "Войти" }}</button>
    </form>
    <InstallCard />
    <button class="btn ghost" @click="demo">Посмотреть демо (выдуманная семья)</button>
  </main>
</template>
