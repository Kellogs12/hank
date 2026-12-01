import { Marked } from "marked";
import TemplateCache from "../../utils/templateCache";

// Release notes are Markdown, never HTML: this page can reach the app's native bridges, so raw HTML shows as text
const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const notes = new Marked({ gfm: true, breaks: true, renderer: { html: ({ text }) => escapeHtml(text) } });

export async function getUpdateModalTemplate(currentVersion: string, latestVersion: string, releaseNotes: string): Promise<string> {
    let template = TemplateCache.load(__dirname, 'update-modal');
    
    const markdown = await notes.parse(String(releaseNotes ?? ""));

    return template
        .replace("{{ releaseNotes }}", () => markdown)
        .replace(/\{\{\s*currentVersion\s*\}\}/g, currentVersion)
        .replace(/\{\{\s*newVersion\s*\}\}/g, latestVersion);
}
