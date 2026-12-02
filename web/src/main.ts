import { createPinia } from "pinia";
import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./router";
import { listenForInstall } from "./shared/install";
import "./assets/theme.css";

listenForInstall();

try {
  const t = localStorage.getItem("rodoslovnaya.theme");
  if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t);
} catch {
  /* storage blocked: follow the system */
}

createApp(App).use(createPinia()).use(router).mount("#app");

// Offline shell: cache the app files so it opens without a connection.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
}
