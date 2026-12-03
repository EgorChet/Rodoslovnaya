const ZOOM_KEY = "rodoslovnaya.zoom";
const ASKED_KEY = "rodoslovnaya.zoom.asked";

export function hasChosenZoom(): boolean {
  try {
    return localStorage.getItem(ZOOM_KEY) !== null;
  } catch {
    return true; // cannot remember anything: do not ask
  }
}
export function wasAsked(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === "1";
  } catch {
    return true;
  }
}
export function markAsked() {
  try {
    localStorage.setItem(ASKED_KEY, "1");
  } catch {
    /* ignore */
  }
}
export function applyZoom(v: string) {
  document.documentElement.style.setProperty("--ui-zoom", v);
  try {
    localStorage.setItem(ZOOM_KEY, v);
  } catch {
    /* ignore */
  }
}
