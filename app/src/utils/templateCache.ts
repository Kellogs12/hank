// Every src/components/**/*.html by file name, put together by copyComponents.js at build time: the
// sandboxed preload can't read files
const templates: Record<string, string> = require("../components/templates.json");

const TemplateCache = {
    load(templateName: string): string {
        const html = templates[templateName];
        if (html === undefined) throw new Error(`No template called ${templateName}`);
        return html;
    },
};

export default TemplateCache;
