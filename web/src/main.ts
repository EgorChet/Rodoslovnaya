import { createPinia } from "pinia";
import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./router";
import { listenForInstall } from "./shared/install";
import "./assets/theme.css";

listenForInstall();

try {
  const z = localStorage.getItem("rodoslovnaya.zoom");
  if (z) document.documentElement.style.setProperty("--ui-zoom", z);
} catch {
  /* storage blocked: normal size */
}
try {
  const t = localStorage.getItem("rodoslovnaya.theme");
  if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t);
} catch {
  /* storage blocked: follow the system */
}

createApp(App).use(createPinia()).use(router).mount("#app");

/**
 * The start screen stays until the app has its data, but at least ~1.5 s so the logo animation plays through and
 * the app does not flash by; then it fades away smoothly. `window.__hideSplash` is called by App.vue.
 */
const SPLASH_MIN_MS = 1500;
let splashGone = false;
(window as unknown as { __hideSplash: () => void }).__hideSplash = () => {
  if (splashGone) return;
  splashGone = true;
  const el = document.getElementById("splash");
  if (!el) return;
  const wait = Math.max(0, SPLASH_MIN_MS - performance.now());
  setTimeout(() => {
    el.classList.add("hide");
    setTimeout(() => el.remove(), 520);
  }, wait);
};
setTimeout(() => (window as unknown as { __hideSplash: () => void }).__hideSplash(), 7000); // never stay forever

// Offline shell: cache the app files so it opens without a connection.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
}

// After a new deploy an open tab may still point at files of the old build. Reload once to get the new one.
window.addEventListener("vite:preloadError", (e) => {
  e.preventDefault();
  try {
    if (sessionStorage.getItem("rodoslovnaya.reloaded") === "1") return;
    sessionStorage.setItem("rodoslovnaya.reloaded", "1");
  } catch {
    /* ignore */
  }
  // a page file of the old build is gone after a deploy: reload, but never in the middle of an upload or a form
  const reloadWhenIdle = () => (busy() ? void setTimeout(reloadWhenIdle, 1500) : location.reload());
  reloadWhenIdle();
});

// An installed copy keeps its old files for a while. On every start and every return to the app, ask the server which
// build is current; if it differs, fetch the fresh page and reload (once), otherwise show an "update" bar.
let hiddenAt = 0;
let awayFor = 0; // how long the app was in the background before coming back
/** True while someone is in the middle of something: an open form or photo, or typing. Never reload then. */
const busy = () => Boolean(document.querySelector(".sheet-back, .viewer, .av-lb, .lightbox, input:focus, textarea:focus")) || ((window as unknown as { __rodoBusy?: number }).__rodoBusy ?? 0) > 0;
/**
 * `manual` is a deliberate refresh (pull down). Otherwise a new version is applied only when it cannot disturb anyone:
 * right after the app is opened, or after it was away for a long time. In the middle of use only a small bar appears.
 */
async function checkForUpdate(manual = false) {
  if (!import.meta.env.PROD) return;
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: "no-store" });
    const { build } = (await res.json()) as { build?: string };
    if (!build || build === __APP_BUILD_ID__) return;
    const refresh = async () => {
      try {
        await fetch(location.pathname, { cache: "reload" }); // replaces the cached copy of the page
        for (const k of await caches.keys()) await caches.delete(k);
      } catch {
        /* ignore */
      }
      location.reload();
    };
    let tried = false;
    try {
      tried = sessionStorage.getItem("rodoslovnaya.updated") === build;
      sessionStorage.setItem("rodoslovnaya.updated", build);
    } catch {
      /* ignore */
    }
    const justOpened = performance.now() < 6000;
    const longAway = awayFor > 15 * 60 * 1000;
    if (manual || ((justOpened || longAway) && !busy() && !tried)) return void (await refresh());
    if (document.getElementById("update-bar")) return;
    // a calm card above the bottom menu: it never covers what is being typed and warns to finish first
    const bar = document.createElement("div");
    bar.id = "update-bar";
    bar.setAttribute("role", "status");
    bar.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(var(--tab-h,64px) + env(safe-area-inset-bottom,0px) + 10px);z-index:100;padding:12px 14px;border-radius:16px;background:#2b2118;color:#fff;font:15px system-ui;box-shadow:0 8px 28px rgba(0,0,0,.35);display:grid;gap:10px;max-width:520px;margin:0 auto";
    bar.innerHTML = '<div><b style="font-size:16px">Вышла новая версия</b><div style="opacity:.85;margin-top:2px;line-height:1.35">Сначала закончите то, что делаете: после обновления страница перезагрузится.</div></div>';
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;justify-content:flex-end";
    const later = document.createElement("button");
    later.textContent = "Позже";
    later.style.cssText = "min-height:44px;padding:0 16px;border:1px solid rgba(255,255,255,.35);border-radius:12px;background:transparent;color:#fff;font:600 15px system-ui";
    later.onclick = () => bar.remove();
    const btn = document.createElement("button");
    btn.textContent = "Обновить сейчас";
    btn.style.cssText = "min-height:44px;padding:0 18px;border:0;border-radius:12px;background:#e48a62;color:#1b0f08;font:700 15px system-ui";
    btn.onclick = () => void refresh();
    row.appendChild(later);
    row.appendChild(btn);
    bar.appendChild(row);
    document.body.appendChild(bar);
  } catch {
    /* offline or no version file: stay as we are */
  }
}
(window as unknown as { __checkForUpdate: (manual?: boolean) => Promise<void> }).__checkForUpdate = checkForUpdate;
void checkForUpdate();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") hiddenAt = Date.now();
  else {
    awayFor = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    void checkForUpdate();
  }
});
