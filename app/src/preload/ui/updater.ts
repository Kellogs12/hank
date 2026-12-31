import { ipcRenderer } from "electron";
import { IPC_CHANNELS } from "../../constants";
import { getLogger } from "../../utils/logger";
import Helpers from "../../utils/Helpers";
import { alertAPI } from "../api/alert";
import { makeAccessible } from "./accessibility";

// The "Update available" popup. The main process (core/Updater.ts) looks for the release, and downloads,
// checks and opens it.
const logger = getLogger("Updater");
const SKIPPED_VERSION_KEY = "dxbi.skippedUpdate";

const skip = (version: string) => { try { localStorage.setItem(SKIPPED_VERSION_KEY, version); } catch { /* not available */ } };
const skipped = () => { try { return localStorage.getItem(SKIPPED_VERSION_KEY); } catch { return null; } };

async function install(button: HTMLElement): Promise<void> {
    button.innerText = "Downloading...";
    button.style.pointerEvents = "none";
    try {
        await ipcRenderer.invoke(IPC_CHANNELS.UPDATE_INSTALL);
        button.innerText = "Downloaded!";
    } catch (error) {
        logger.error(`Update failed: ${(error as Error).message}`);
        button.innerText = "Download Failed";
        button.style.pointerEvents = "auto";
    }
}

/** @param viewerAsked they pressed the button: say so when there's nothing new or the check fails */
export async function checkForUpdates(viewerAsked: boolean): Promise<void> {
    try {
        const { current, latest, html } = await ipcRenderer.invoke(IPC_CHANNELS.UPDATE_CHECK) as { current: string; latest: string; html: string | null };
        if (!html) {
            if (viewerAsked) await alertAPI.showAlert("info", "No update available!", `You're running the latest version (v${current}).`, ["OK"]);
            return;
        }
        // A version the viewer dismissed isn't offered again at startup, only when they check themselves
        if (!viewerAsked && skipped() === latest) return;
        // (at startup the answer can come before Stremio has drawn its first page)
        const modals = await Helpers.waitForElm(".modals-container", 30000);
        modals.innerHTML = html;
        makeAccessible(document.getElementById("updateModalContainer"));
        document.getElementById("updateModalContainer")?.querySelectorAll("[data-dismiss]")
            .forEach((el) => el.addEventListener("click", () => skip(latest)));
        const button = document.getElementById("download-update");
        button?.addEventListener("click", () => { skip(latest); install(button); });
    } catch (error) {
        logger.error(`Failed to check for updates: ${(error as Error).message}`);
        if (viewerAsked) await alertAPI.showAlert("error", "Update check failed", "Could not check for updates. Please check your internet connection.", ["OK"]);
    }
}
