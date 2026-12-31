/**
 * The app's own controls are drawn as <div>s in Stremio's style: a keyboard couldn't reach the
 * switches or press the buttons, and a screen reader didn't say what they were. This gives everything
 * under `root` a role, a name and Enter/Space, and keeps switches saying whether they're on.
 */
import { CLASSES } from "../../constants";

const CONTROL = "div.button-container-zVLH6:not(.addon-container-lC5KN)";

function describe(el: HTMLElement): void {
    const isSwitch = el.classList.contains("toggle-container-lZfHP");
    if (!el.hasAttribute("role")) {
        el.setAttribute("role", isSwitch ? "switch" : "button");
        el.tabIndex = 0;
        el.style.removeProperty("outline"); // (several switched the focus ring off)
        const row = el.closest('[class*="option-"], .addon-container-lC5KN');
        const name = el.textContent?.trim() || el.title || row?.querySelector('[class*="label-"], [class*="name-container"]')?.textContent?.trim();
        if (name) el.setAttribute("aria-label", name);
    }
    const on = String(el.classList.contains(CLASSES.CHECKED));
    if (isSwitch && el.getAttribute("aria-checked") !== on) el.setAttribute("aria-checked", on);
}

export function makeAccessible(root: HTMLElement | null): void {
    if (!root || root.dataset.dxNamed) return;
    root.dataset.dxNamed = "1";
    const all = () => root.querySelectorAll<HTMLElement>(CONTROL).forEach(describe);
    all();
    // rows are added as each setting is read, and a press only changes a class
    new MutationObserver(all).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    root.addEventListener("keydown", e => {
        const el = e.target as HTMLElement;
        if (e.defaultPrevented || (e.key !== "Enter" && e.key !== " ") || !el.matches(CONTROL)) return;
        e.preventDefault();
        e.stopPropagation();
        el.click();
    });
}
