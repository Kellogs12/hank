import { Marked } from "marked";
import TemplateCache from "../../utils/templateCache";

// Release notes are Markdown, never HTML: this page can reach the app's native bridges, so raw HTML shows as text
const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const attr = (text: string) => escapeHtml(text).replace(/"/g, "&quot;");
const notes = new Marked({
    gfm: true, breaks: true,
    renderer: {
        html: ({ text }) => escapeHtml(text),
        // Web links only: a javascript: link would run in this page when clicked
        link({ href, title, tokens }) {
            const text = this.parser.parseInline(tokens);
            if (!/^https?:\/\//i.test(href)) return text;
            return `<a href="${attr(href)}"${title ? ` title="${attr(title)}"` : ""}>${text}</a>`;
        },
    },
});

export async function getUpdateModalTemplate(currentVersion: string, latestVersion: string, releaseNotes: string): Promise<string> {
    let template = TemplateCache.load(__dirname, 'update-modal');
    
    const markdown = await notes.parse(String(releaseNotes ?? ""));

    return template
        .replace("{{ releaseNotes }}", () => markdown)
        .replace(/\{\{\s*currentVersion\s*\}\}/g, currentVersion)
        .replace(/\{\{\s*newVersion\s*\}\}/g, latestVersion);
}
