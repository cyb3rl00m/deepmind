/** Toasts, confirmation dialogs and error boxes. */
import type { IntegrationErrorInfo } from "../../shared/types";
import { button, h, icon, replace, type IconName } from "./dom";

export type Tone = "ok" | "err" | "warn" | "info";

const TONE_ICON: Record<Tone, IconName> = { ok: "check", err: "alert", warn: "alert", info: "info" };

export function toast(message: string, tone: Tone = "info", ms = 4500): void {
  const root = document.getElementById("toasts");
  if (!root) return;
  const el = h("div", { class: `toast ${tone}` }, icon(TONE_ICON[tone]), h("div", { text: message }));
  root.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

export function errorToast(err: IntegrationErrorInfo): void {
  toast(err.recovery ? `${err.message} ${err.recovery}` : err.message, "err", 8000);
}

/** Non-blocking confirmation dialog. Resolves true when the user confirms. */
export function confirmDialog(title: string, message: string, confirmLabel = "Confirm"): Promise<boolean> {
  return new Promise((resolve) => {
    const root = document.getElementById("modal-root");
    if (!root) return resolve(false);
    const close = (v: boolean) => {
      replace(root);
      document.removeEventListener("keydown", onKey);
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(false);
    };
    document.addEventListener("keydown", onKey);
    const confirmBtn = button(confirmLabel, () => close(true), { variant: "danger" });
    replace(
      root,
      h(
        "div",
        { class: "modal-backdrop", onClick: (e) => e.target === e.currentTarget && close(false) },
        h(
          "div",
          { class: "modal", attrs: { role: "dialog", "aria-modal": "true", "aria-label": title } },
          h("h3", { text: title }),
          h("p", { text: message }),
          h("div", { class: "row" }, button("Cancel", () => close(false), { variant: "ghost" }), confirmBtn),
        ),
      ),
    );
    confirmBtn.focus();
  });
}

export function alertBox(tone: Tone, title: string, body?: string | Node | null, extra?: Node | null): HTMLDivElement {
  return h(
    "div",
    { class: `alert ${tone}`, attrs: { role: tone === "err" ? "alert" : "status" } },
    icon(TONE_ICON[tone], 18),
    h("div", { class: "alert-body" }, h("div", { class: "alert-title", text: title }), body ? (typeof body === "string" ? h("div", { text: body }) : body) : null, extra ?? null),
  );
}

/** Detailed error box (code + recovery) or a compact one, depending on the diagnostics setting. */
export function errorBox(err: IntegrationErrorInfo, detailed: boolean): HTMLDivElement {
  return alertBox(
    "err",
    err.message,
    err.recovery ? h("div", { class: "recovery", text: err.recovery }) : null,
    detailed ? h("div", { class: "code", text: `Error code: ${err.code}` }) : null,
  );
}
