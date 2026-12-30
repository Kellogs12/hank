import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync, unlinkSync, renameSync } from "fs";
import { net, shell } from "electron";
import { join } from "path";
import Properties from "./Properties";
import { MetaData } from "../interfaces/MetaData";
import { getLogger } from "../utils/logger";
import { FILE_EXTENSIONS, URLS } from "../constants";
import ExtractMetaData from "../utils/ExtractMetaData";
import RegistryMetaData from "../interfaces/RegistryMetaData";
import Helpers from "../utils/Helpers";
import { BUILT_IN_PLUGIN, BUILT_IN_UPDATE_URL, signed } from "./PluginSignature";
import { modFileName } from "./pageFilters";
import { THEME_SCHEME } from "./CrossSite";

class ModManager {
    private static logger = getLogger("ModManager");

    // Every name below can come from the page (an element's attribute, a registry link): a plain
    // .plugin.js or .theme.css name only, so it can't read, write or delete anything outside the mods folders
    private static modPath(fileName: string, type: "plugin" | "theme"): string | null {
        const name = modFileName(fileName, type);
        if (!name) {
            this.logger.warn(`Refused a ${type} file name that isn't a plain ${type} file: ${String(fileName).slice(0, 200)}`);
            return null;
        }
        return join(type === "plugin" ? Properties.pluginsPath : Properties.themesPath, name);
    }

    public static getPluginContent(pluginName: string): string | null {
        const pluginPath = this.modPath(pluginName, "plugin");
        if (!pluginPath) return null;
        if (!existsSync(pluginPath)) return null;
        return readFileSync(pluginPath, "utf-8");
    }

    public static list(type: "plugin" | "theme"): string[] {
        const dir = type === "plugin" ? Properties.pluginsPath : Properties.themesPath;
        if (!existsSync(dir)) return [];
        return readdirSync(dir).filter((f) => modFileName(f, type) && statSync(join(dir, f)).isFile());
    }

    public static metaData(fileName: string, type: "plugin" | "theme"): MetaData | null {
        const path = this.modPath(fileName, type);
        if (!path || !existsSync(path)) return null;
        const metaData = ExtractMetaData.extractMetadataFromText(readFileSync(path, "utf-8"));
        if (!metaData) this.logger.error(`Metadata comments not found in the file: ${path}`);
        return metaData;
    }

    /** The theme as a link the page can load, or null when there's no such theme */
    public static themeUrl(fileName: string): string | null {
        const path = this.modPath(fileName, "theme");
        return path && existsSync(path) ? `${THEME_SCHEME}://themes/${encodeURIComponent(fileName)}` : null;
    }

    public static openFolder(type: "plugin" | "theme"): void {
        const folderPath = type === "plugin" ? Properties.pluginsPath : Properties.themesPath;
        shell.openPath(folderPath).then(error => {
            if (error) this.logger.error(`Failed to open folder ${folderPath}: ${error}`);
        });
    }

    public static async fetchMods(): Promise<{ plugins: unknown[]; themes: unknown[] }> {
        const response = await net.fetch(URLS.REGISTRY);
        return response.json();
    }

    public static async downloadMod(modLink: string, type: "plugin" | "theme"): Promise<string> {
        this.logger.info(`Downloading ${type} from: ${modLink}`);
        const response = await net.fetch(modLink);
        if (!response.ok) throw new Error(`Failed to download: ${response.status}`);
        
        const saveDir = type === "plugin" ? Properties.pluginsPath : Properties.themesPath;
        if (!existsSync(saveDir)) mkdirSync(saveDir, { recursive: true });
        
        const filePath = this.modPath(Helpers.getFileNameFromUrl(modLink), type);
        if (!filePath) throw new Error(`That link isn't a ${type} file.`);

        const buffer = Buffer.from(await response.arrayBuffer());
        ModManager.writeAtomic(filePath, buffer);

        this.logger.info(`Downloaded ${type} saved to: ${filePath}`);
        return filePath;
    }

    public static deleteModFile(fileName: string, type: "plugin" | "theme"): void {
        const targetPath = this.modPath(fileName, type);
        if (targetPath && existsSync(targetPath)) {
            unlinkSync(targetPath);
            this.logger.info(`Deleted ${type} file: ${fileName}`);
        }
    }

    // Checked updates wait here until they're accepted: the page never hands back the code to install
    private static pending = new Map<string, string>();

    public static applyUpdate(fileName: string): void {
        const type = fileName.endsWith(FILE_EXTENSIONS.THEME) ? "theme" : "plugin";
        const targetPath = this.modPath(fileName, type);
        const content = this.pending.get(fileName);
        if (!targetPath || !content) throw new Error(`No checked update for ${fileName}.`);
        ModManager.writeAtomic(targetPath, content);
        this.pending.delete(fileName);
    }

    // a new file, then a rename: an update cut short leaves the old mod, never half of a new one
    private static writeAtomic(path: string, data: string | Buffer): void {
        writeFileSync(path + ".tmp", data);
        renameSync(path + ".tmp", path);
    }

    public static async checkUpdateData(itemFile: string): Promise<{
        hasUpdate: boolean;
        newMetaData?: MetaData;
        installedMetaData?: MetaData;
        registryVersion?: string | null;
        updateUrl?: string;
    } | null> {
        const type = itemFile.endsWith(FILE_EXTENSIONS.THEME) ? "theme" : "plugin";
        const installedMetaData = this.metaData(itemFile, type);
        if (!installedMetaData?.updateUrl || installedMetaData.updateUrl === "none") return null;

        try {
            // older copies of Hank's plugin name the main branch as their updateUrl
            const builtIn = itemFile === BUILT_IN_PLUGIN;
            const url = builtIn ? BUILT_IN_UPDATE_URL : installedMetaData.updateUrl;
            // over plain http anyone on the network could swap the update for their own code
            if (!/^https:\/\//i.test(url)) {
                this.logger.warn(`Not checking ${itemFile} for updates: its updateUrl isn't an https link`);
                return null;
            }
            const request = await net.fetch(url);
            if (request.status !== 200) return null;

            const responseText = await request.text();
            const extractedMetaData = ExtractMetaData.extractMetadataFromText(responseText) as MetaData | null;
            
            if (!extractedMetaData) {
                this.logger.warn(`Failed to check for updates for the ${type} ${installedMetaData.name}. The provided updateUrl leads to content with invalid metadata.`);
                return null;
            }

            if (Helpers.isNewerVersion(extractedMetaData.version, installedMetaData.version)) {
                if (builtIn) {
                    const sig = await net.fetch(`${url}.sig`);
                    if (sig.status !== 200 || !signed(responseText, await sig.text())) {
                        this.logger.warn(`Refused the ${installedMetaData.name} update: it isn't signed with Hank's key`);
                        return null;
                    }
                }
                this.logger.info(`New update found for plugin ${installedMetaData.name} (v${installedMetaData.version} -> v${extractedMetaData.version})`)

                let registryVersion = null;
                if (type === "plugin") {
                    registryVersion = await this.getRegistryPluginVersion(itemFile);
                }
                
                this.pending.set(itemFile, responseText);
                return {
                    hasUpdate: true,
                    newMetaData: extractedMetaData,
                    installedMetaData,
                    registryVersion,
                    updateUrl: installedMetaData.updateUrl
                };
            }
            return { hasUpdate: false, installedMetaData };
        } catch (error) {
            this.logger.error(`Error checking updates for ${itemFile}: ${(error as Error).message}`);
            return null;
        }
    }

    private static async getRegistryPluginVersion(itemFile: string): Promise<string | null> {
        let registryData = await this.fetchMods();
        let registryPlugins = registryData.plugins as unknown[] || [];
        const plugin = registryPlugins.find(p => (p as RegistryMetaData).download?.endsWith(itemFile)) as RegistryMetaData | undefined;
        return plugin ? plugin.version : null;
    }
}
    
export default ModManager;