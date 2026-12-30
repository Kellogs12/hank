import { ipcRenderer } from "electron";
import { IPC_CHANNELS } from "../constants";
import { type MetaData } from "../interfaces/MetaData";

// Plugins and themes on disk, through the main process (core/ModManager.ts): the page's sandbox has no files
type ModType = "plugin" | "theme";
export type ModUpdate = {
    hasUpdate: boolean;
    newMetaData?: MetaData;
    installedMetaData?: MetaData;
    registryVersion?: string | null;
    updateUrl?: string;
};

export const mods = {
    list: (type: ModType): string[] => ipcRenderer.sendSync(IPC_CHANNELS.MODS_LIST, type) ?? [],
    metaData: (fileName: string, type: ModType): MetaData | null => ipcRenderer.sendSync(IPC_CHANNELS.MODS_META, fileName, type),
    plugin: (fileName: string): string | null => ipcRenderer.sendSync(IPC_CHANNELS.MODS_PLUGIN, fileName),
    themeUrl: (fileName: string): string | null => ipcRenderer.sendSync(IPC_CHANNELS.MODS_THEME_URL, fileName),
    remove: (fileName: string, type: ModType): void => { ipcRenderer.sendSync(IPC_CHANNELS.MODS_DELETE, fileName, type); },
    openFolder: (type: ModType): void => ipcRenderer.send(IPC_CHANNELS.MODS_OPEN_FOLDER, type),
    registry: (): Promise<{ plugins: unknown[]; themes: unknown[] }> => ipcRenderer.invoke(IPC_CHANNELS.MODS_REGISTRY),
    download: (link: string, type: ModType): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.MODS_DOWNLOAD, link, type),
    checkUpdate: (fileName: string): Promise<ModUpdate | null> => ipcRenderer.invoke(IPC_CHANNELS.MODS_CHECK_UPDATE, fileName),
    applyUpdate: (fileName: string): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.MODS_APPLY_UPDATE, fileName),
};
