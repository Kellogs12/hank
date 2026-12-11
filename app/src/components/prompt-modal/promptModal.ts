import TemplateCache from '../../utils/templateCache';
import { escapeHtml } from '../../utils/escapeHtml';

// Plugins pass text here that can come from addons or from what someone typed: it shows as text, never as HTML
export function getPromptModalTemplate(
    promptId: string, 
    title: string,
    message: string,
    defaultValue?: string
): string {
    const modalId = escapeHtml(`prompt-modal-${promptId}`);

    const html = TemplateCache.load(__dirname, 'prompt-modal')
        .replace(/\{\{\s*modalId\s*\}\}/g, () => modalId)
        .replace(/\{\{\s*title\s*\}\}/g, () => escapeHtml(title))
        .replace(/\{\{\s*message\s*\}\}/g, () => escapeHtml(message))
        .replace(/\{\{\s*defaultValue\s*\}\}/g, () => escapeHtml(defaultValue ?? ""));

    return html;
}
