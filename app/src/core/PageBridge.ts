import { ipcMain, type BrowserWindow } from "electron";
import { IPC_CHANNELS } from "../constants";
import { getLogger } from "../utils/logger";
import { openOutside } from "../utils/SafeLinks";
import DiscordPresence, { discordRunning } from "./DiscordPresence";
import ModManager from "./ModManager";
import Updater from "./Updater";

// What the sandboxed preload can't do itself: plugin and theme files, app updates, the Discord status.
// Every name and link is checked by the class that uses it.
const logger = getLogger("PageBridge");
const DISCORD_METHODS = ["start", "stop", "setPlaying", "setPaused", "setExploring", "setMainMenu"] as const;
const modType = (type: unknown) => (type === "theme" ? "theme" : "plugin");

// Answered at once, as the disk reads in the page were. A page waiting on an answer that never comes would hang.
function answer(channel: string, fn: (...args: any[]) => unknown): void {
    ipcMain.on(channel, (event, ...args) => {
        try {
            event.returnValue = fn(...args) ?? null;
        } catch (err) {
            logger.error(`${channel}: ${(err as Error).message}`);
            event.returnValue = null;
        }
    });
}

export function setupPageBridge(getMain: () => BrowserWindow | null): void {
    answer(IPC_CHANNELS.APP_VERSION, () => Updater.getCurrentVersion());
    answer(IPC_CHANNELS.MODS_LIST, (type) => ModManager.list(modType(type)));
    answer(IPC_CHANNELS.MODS_META, (name, type) => ModManager.metaData(name, modType(type)));
    answer(IPC_CHANNELS.MODS_PLUGIN, (name) => ModManager.getPluginContent(name));
    answer(IPC_CHANNELS.MODS_THEME_URL, (name) => ModManager.themeUrl(name));
    answer(IPC_CHANNELS.MODS_DELETE, (name, type) => ModManager.deleteModFile(name, modType(type)));
    ipcMain.on(IPC_CHANNELS.MODS_OPEN_FOLDER, (_, type) => ModManager.openFolder(modType(type)));
    ipcMain.handle(IPC_CHANNELS.MODS_REGISTRY, () => ModManager.fetchMods());
    ipcMain.handle(IPC_CHANNELS.MODS_DOWNLOAD, async (_, link, type) => { await ModManager.downloadMod(String(link), modType(type)); });
    ipcMain.handle(IPC_CHANNELS.MODS_CHECK_UPDATE, (_, name) => ModManager.checkUpdateData(String(name)));
    ipcMain.handle(IPC_CHANNELS.MODS_APPLY_UPDATE, (_, name) => ModManager.applyUpdate(String(name)));

    ipcMain.handle(IPC_CHANNELS.UPDATE_CHECK, () => Updater.check());
    ipcMain.handle(IPC_CHANNELS.UPDATE_INSTALL, () => Updater.install());

    DiscordPresence.onReady = () => {
        const win = getMain();
        if (win && !win.isDestroyed()) win.webContents.send(IPC_CHANNELS.DISCORD_READY);
    };
    ipcMain.handle(IPC_CHANNELS.DISCORD_RUNNING, () => discordRunning());
    ipcMain.on(IPC_CHANNELS.DISCORD, (_, method, ...args) => {
        if (DISCORD_METHODS.includes(method)) (DiscordPresence as any)[method](...args);
    });

    ipcMain.on(IPC_CHANNELS.OPEN_OUTSIDE, (_, url) => openOutside(String(url)));
}
