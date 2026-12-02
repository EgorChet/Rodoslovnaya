import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { api } from "@/shared/api";

const KEY = "rodoslovnaya.auth";

type Saved = { token: string; role: "admin" | "viewer" } | { demo: true };

function read(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
  } catch {
    return null;
  }
}

export const useAuth = defineStore("auth", () => {
  const saved = read();
  const token = ref<string | null>(saved && "token" in saved ? saved.token : null);
  const role = ref<"admin" | "viewer" | null>(saved && "token" in saved ? saved.role : null);
  const demo = ref(Boolean(saved && "demo" in saved));

  const signedIn = computed(() => Boolean(token.value) || demo.value);
  const isAdmin = computed(() => role.value === "admin");

  function persist() {
    try {
      if (token.value && role.value) localStorage.setItem(KEY, JSON.stringify({ token: token.value, role: role.value }));
      else if (demo.value) localStorage.setItem(KEY, JSON.stringify({ demo: true }));
      else localStorage.removeItem(KEY);
    } catch {
      /* private mode: keep it in memory only */
    }
  }

  async function login(password: string) {
    const res = await api<{ token: string; role: "admin" | "viewer" }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    });
    token.value = res.token;
    role.value = res.role;
    demo.value = false;
    persist();
  }

  function startDemo() {
    token.value = null;
    role.value = null;
    demo.value = true;
    persist();
  }

  function logout() {
    token.value = null;
    role.value = null;
    demo.value = false;
    persist();
  }

  return { token, role, demo, signedIn, isAdmin, login, startDemo, logout };
});
