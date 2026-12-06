// Text from mod files and the mod registry goes into pages that can reach the app's bridges: never as HTML
export const escapeHtml = (text: unknown): string =>
    String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
