import { ref } from "vue";

/** One shared "Are you sure?" window. `await askConfirm(...)` gives true only if the person pressed the red button. */
export const confirmState = ref<{ title: string; text: string; label: string; resolve: (ok: boolean) => void } | null>(null);

export function askConfirm(title: string, text = "", label = "Да, удалить"): Promise<boolean> {
  return new Promise((resolve) => {
    confirmState.value = {
      title,
      text,
      label,
      resolve: (ok) => {
        confirmState.value = null;
        resolve(ok);
      },
    };
  });
}
