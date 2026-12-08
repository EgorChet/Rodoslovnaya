import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { ADMIN_EMAIL, ApiError, BRANCH_EMAIL, FAMILY_EMAIL, refreshSession, signIn, type AuthResult } from "@/shared/api";

const KEY = "rodoslovnaya.auth";
const ACTOR_KEY = "rodoslovnaya.author";

type Session = { access: string; refresh: string; expiresAt: number; role: "admin" | "viewer" | "branch" };
type Saved = Session | { demo: true };

function read(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
  } catch {
    return null;
  }
}

export const useAuth = defineStore("auth", () => {
  const saved = read();
  const session = ref<Session | null>(saved && "access" in saved ? saved : null);
  const demo = ref(Boolean(saved && "demo" in saved));

  const signedIn = computed(() => Boolean(session.value) || demo.value);
  const role = computed(() => session.value?.role ?? null);
  const isAdmin = computed(() => role.value === "admin");
  const isBranch = computed(() => role.value === "branch");

  function persist() {
    try {
      if (session.value) localStorage.setItem(KEY, JSON.stringify(session.value));
      else if (demo.value) localStorage.setItem(KEY, JSON.stringify({ demo: true }));
      else localStorage.removeItem(KEY);
    } catch {
      /* private mode: keep it in memory only */
    }
  }

  function adopt(r: AuthResult) {
    session.value = {
      access: r.access_token,
      refresh: r.refresh_token,
      expiresAt: Date.now() + (r.expires_in - 30) * 1000,
      role: r.user.email.toLowerCase() === ADMIN_EMAIL ? "admin" : r.user.email.toLowerCase() === BRANCH_EMAIL ? "branch" : "viewer",
    };
    demo.value = false;
    persist();
  }

  /** One password field: the same box serves the admin and the family, so try both accounts. */
  async function login(password: string) {
    for (const email of [ADMIN_EMAIL, FAMILY_EMAIL, BRANCH_EMAIL]) {
      try {
        adopt(await signIn(email, password));
        return;
      } catch (e) {
        if (e instanceof ApiError && (e.status === 400 || e.status === 401)) continue;
        throw e;
      }
    }
    throw new ApiError(401, "wrong password");
  }

  /** A valid access token; refreshed silently when it is about to expire. */
  async function accessToken(): Promise<string> {
    const s = session.value;
    if (!s) throw new ApiError(401, "Нужно войти");
    if (Date.now() < s.expiresAt) return s.access;
    try {
      adopt(await refreshSession(s.refresh));
    } catch (e) {
      if (e instanceof ApiError && e.status !== 0) logout();
      throw e;
    }
    return session.value!.access;
  }

  /** The name shown in the history and on notes. The family shares one password, so people type their own name once. */
  const actor = ref(readActor());
  function readActor(): string {
    try {
      return localStorage.getItem(ACTOR_KEY) ?? "";
    } catch {
      return "";
    }
  }
  function setActor(name: string) {
    actor.value = name.trim();
    try {
      localStorage.setItem(ACTOR_KEY, actor.value);
    } catch {
      /* ignore */
    }
  }
  // Сергей always signs as himself, whatever name was saved on this device by someone else.
  const actorName = computed(() => (isBranch.value ? "Сергей Борисенков" : actor.value || (isAdmin.value ? "Егор (админ)" : "Семья")));

  function startDemo() {
    session.value = null;
    demo.value = true;
    persist();
  }

  function logout() {
    session.value = null;
    demo.value = false;
    persist();
  }

  return { actor, actorName, setActor, session, demo, signedIn, role, isAdmin, isBranch, login, accessToken, startDemo, logout };
});
