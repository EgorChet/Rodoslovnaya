/**
 * "Something important is in progress" (a photo upload, saving a profile photo). While it is above zero the app never
 * reloads itself for an update, whatever the reason. Counted, so several things at once work.
 */
let count = 0;
function publish() {
  (window as unknown as { __rodoBusy: number }).__rodoBusy = count;
}
export function beginBusy() {
  count++;
  publish();
}
export function endBusy() {
  count = Math.max(0, count - 1);
  publish();
}
export async function whileBusy<T>(fn: () => Promise<T>): Promise<T> {
  beginBusy();
  try {
    return await fn();
  } finally {
    endBusy();
  }
}
