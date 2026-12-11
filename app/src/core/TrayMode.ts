import { app, BrowserWindow, ipcMain, Menu, nativeImage, Tray } from "electron";
import { existsSync, unlinkSync, writeFileSync } from "fs";
import { join } from "path";
import { IPC_CHANNELS } from "../constants";
import logger from "../utils/logger";

// "Keep Hank in the tray": closing the window hides it and Hank starts at login, hidden, so the
// page keeps running and Remind me can still say new episodes when the window isn't open.
export default class TrayMode {
    private static tray: Tray | null = null;
    private static quitting = false;
    private static getWindow: () => BrowserWindow | null = () => null;

    private static flag(): string { return join(app.getPath("userData"), "tray"); }
    public static isEnabled(): boolean { return existsSync(this.flag()); }

    /** Started at login by the tray mode: the window stays hidden until opened from the tray */
    public static startHidden(): boolean {
        return this.isEnabled() && (process.argv.includes("--hidden") || app.getLoginItemSettings().wasOpenedAsHidden === true);
    }

    public static setup(getWindow: () => BrowserWindow | null): void {
        this.getWindow = getWindow;
        app.on("before-quit", () => { this.quitting = true; });
        ipcMain.on(IPC_CHANNELS.TRAY_STATUS, (event) => { event.returnValue = this.isEnabled(); });
        // (it also sets start-at-login: only a real yes or no from the switch)
        ipcMain.on(IPC_CHANNELS.TRAY_SET_ENABLED, (_, on: unknown) => { if (typeof on === "boolean") this.set(on); });
        if (this.isEnabled()) this.showIcon();
    }

    /** Call for the main window: with the tray mode on, closing it only hides it */
    public static attach(win: BrowserWindow): void {
        win.on("close", (e) => {
            if (this.quitting || !this.isEnabled()) return;
            e.preventDefault();
            // Leave the player first, so nothing keeps playing behind the hidden window
            win.webContents.executeJavaScript("location.hash.startsWith('#/player') && history.back()").catch(() => {});
            win.hide();
        });
    }

    public static open(): void {
        const win = this.getWindow();
        if (!win || win.isDestroyed()) return;
        if (win.isMinimized()) win.restore();
        win.show();
        win.focus();
    }

    private static set(on: boolean): void {
        try {
            if (on) writeFileSync(this.flag(), "1");
            else unlinkSync(this.flag());
        } catch { /* already that way */ }
        // Not on Linux: Electron can't add login items there
        if (process.platform !== "linux") app.setLoginItemSettings({ openAtLogin: on, openAsHidden: on, args: on ? ["--hidden"] : [] });
        if (on) this.showIcon();
        else { this.tray?.destroy(); this.tray = null; }
        logger.info(`Tray mode ${on ? "on" : "off"}`);
    }

    private static showIcon(): void {
        if (this.tray) return;
        const file = process.platform === "win32" ? "icon.ico" : "icon.png";
        const icon = nativeImage.createFromPath(join(__dirname, "..", "..", "images", file)).resize({ width: 16, height: 16 });
        this.tray = new Tray(icon);
        this.tray.setToolTip("Hank");
        this.tray.setContextMenu(Menu.buildFromTemplate([
            { label: "Open Hank", click: () => this.open() },
            { type: "separator" },
            { label: "Quit Hank", click: () => app.quit() },
        ]));
        this.tray.on("click", () => this.open());
    }
}
