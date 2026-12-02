import { ref } from "vue";

/** "Add to home screen": one tap where the browser allows it (Chrome/Android), a short hint on iPhone. */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let deferred: InstallEvent | null = null;
export const canPrompt = ref(false);
export const installed = ref(false);
const DISMISS_KEY = "rodoslovnaya.install.dismissed";

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Call once at startup: the browser fires the event early, before any screen exists. */
export function listenForInstall() {
  installed.value = isStandalone();
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    canPrompt.value = true;
  });
  window.addEventListener("appinstalled", () => {
    installed.value = true;
    canPrompt.value = false;
  });
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  canPrompt.value = false;
  return outcome === "accepted";
}

export function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}
export function dismiss() {
  try {
    localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    /* ignore */
  }
}
