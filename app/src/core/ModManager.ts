import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync, unlinkSync, renameSync } from "fs";
import { shell } from "electron";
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

    public static getInstalledThemes(): string[] {
        const dirPath = Properties.themesPath;
        if (!existsSync(dirPath)) return [];
        return readdirSync(dirPath).filter(f => statSync(join(dirPath, f)).isFile());
    }

    public static getInstalledPlugins(): string[] {
        const dirPath = Properties.pluginsPath;
        if (!existsSync(dirPath)) return [];
        return readdirSync(dirPath).filter(f => statSync(join(dirPath, f)).isFile());
    }

    public static isThemeInstalled(fileName: string): boolean {
        return this.getInstalledThemes().includes(fileName);
    }

    public static isPluginInstalled(fileName: string): boolean {
        return this.getInstalledPlugins().includes(fileName);
    }

    public static openFolder(folderPath: string): void {
        shell.openPath(folderPath).then(error => {
            if (error) this.logger.error(`Failed to open folder ${folderPath}: ${error}`);
        });
    }

    public static async fetchMods(): Promise<{ plugins: unknown[]; themes: unknown[] }> {
        const response = await fetch(URLS.REGISTRY);
        return response.json();
    }

    public static async downloadMod(modLink: string, type: "plugin" | "theme"): Promise<string> {
        this.logger.info(`Downloading ${type} from: ${modLink}`);
        const response = await fetch(modLink);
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

    public static saveModFile(fileName: string, type: "plugin" | "theme", content: string): void {
        const targetPath = this.modPath(fileName, type);
        if (!targetPath) throw new Error(`Invalid ${type} file name.`);
        ModManager.writeAtomic(targetPath, content);
    }

    // a new file, then a rename: an update cut short leaves the old mod, never half of a new one
    private static writeAtomic(path: string, data: string | Buffer): void {
        writeFileSync(path + ".tmp", data);
        renameSync(path + ".tmp", path);
    }

    public static async checkUpdateData(itemFile: string): Promise<{
        hasUpdate: boolean;
        newContent?: string;
        newMetaData?: MetaData;
        installedMetaData?: MetaData;
        registryVersion?: string | null;
        updateUrl?: string;
    } | null> {
        const type = itemFile.endsWith(FILE_EXTENSIONS.THEME) ? "theme" : "plugin";
        const itemPath = this.modPath(itemFile, type);
        if (!itemPath) return null;
        
        const installedMetaData = ExtractMetaData.extractMetadataFromFile(itemPath) as MetaData | null;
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
            const request = await fetch(url);
            if (request.status !== 200) return null;

            const responseText = await request.text();
            const extractedMetaData = ExtractMetaData.extractMetadataFromText(responseText) as MetaData | null;
            
            if (!extractedMetaData) {
                this.logger.warn(`Failed to check for updates for the ${type} ${installedMetaData.name}. The provided updateUrl leads to content with invalid metadata.`);
                return null;
            }

            if (Helpers.isNewerVersion(extractedMetaData.version, installedMetaData.version)) {
                if (builtIn) {
                    const sig = await fetch(`${url}.sig`);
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
                
                return {
                    hasUpdate: true,
                    newContent: responseText,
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