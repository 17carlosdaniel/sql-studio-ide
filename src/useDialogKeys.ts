import { useEffect } from "react";
export function useDialogKeys(tool: string, close: () => void) {
  useEffect(() => {
    if (!tool) return;
    const dialog = document.querySelector<HTMLElement>("[role=dialog]"),
      prev = document.activeElement as HTMLElement | null;
    const controls = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          "button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],summary,[tabindex='0']",
        ) ?? [],
      ).filter((el) => el.getClientRects().length > 0);
    if (dialog && !dialog.contains(document.activeElement))
      controls()?.[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
      if (e.key !== "Tab" || !dialog) return;
      const f = controls();
      if (!f?.length) return;
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === f[0]) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        f[0].focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      if (dialog && prev?.isConnected) prev.focus();
    };
  }, [tool]);
}
