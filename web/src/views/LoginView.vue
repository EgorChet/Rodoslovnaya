<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import Icon from "@/components/Icon.vue";
import InstallCard from "@/components/InstallCard.vue";
import { useAuth } from "@/stores/auth";

const auth = useAuth();
const router = useRouter();
const password = ref("");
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
  <main class="page" style="display: grid; min-height: 100dvh; align-content: center; gap: 22px">
    <div>
      <div class="avatar big" style="margin-bottom: 18px; background: var(--accent); color: var(--accent-ink); border-radius: 22px"><Icon name="tree" :size="38" /></div>
      <h1 class="page-title" style="margin: 0 0 6px; font-size: 34px">Родословная</h1>
      <p class="sub">Семейный архив. Введите пароль, который вам дали.</p>
    </div>
    <form @submit.prevent="submit">
      <label class="label" for="pw" style="margin-top: 0">Пароль</label>
      <input id="pw" v-model="password" class="input" type="password" autocomplete="current-password" enterkeyhint="go" />
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <button class="btn block" style="margin-top: 14px" :disabled="busy || !password">{{ busy ? "Входим…" : "Войти" }}</button>
    </form>
    <InstallCard />
    <button class="btn ghost" @click="demo">Посмотреть демо (выдуманная семья)</button>
  </main>
</template>
