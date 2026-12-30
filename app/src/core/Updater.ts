import { app, net, shell } from "electron";
import { readFileSync, writeFileSync } from "fs";
import { createHash } from "crypto";
import { getLogger } from "../utils/logger";
import { basename, join } from "path";
import { getUpdateModalTemplate } from "../components/update-modal/updateModal";
import { URLS } from "../constants";
import Helpers from "../utils/Helpers";

class Updater {
    private static logger = getLogger("Updater");
    private static versionCache: string | null = null;

    /** The newest release: its popup when it's newer and has a download for this computer */
    public static async check(): Promise<{ current: string; latest: string; html: string | null }> {
        const release = await this.getLatestRelease();
        const current = this.getCurrentVersion();
        // Only offer a version once its download for this computer is up (the app builds
        // finish a few minutes after the release is published)
        const offer = Helpers.isNewerVersion(release.version, current) && !!this.findAsset(release.assets);
        return { current, latest: release.version, html: offer ? await getUpdateModalTemplate(current, release.version, release.notes) : null };
    }

    /**
     * The latest published release: its version, notes and downloads
     */
    public static async getLatestRelease(): Promise<{ version: string, notes: string, assets: { name: string, browser_download_url: string, digest?: string }[] }> {
        const response = await net.fetch(URLS.RELEASES_API);
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        const version = String(data.tag_name || "").replace(/^v/, "");
        this.logger.info(`Latest version available: v${version}`);
        return { version, notes: data.body || "No release notes available.", assets: data.assets || [] };
    }

    /**
     * Get the current installed version
     */
    public static getCurrentVersion(): string {
        if (this.versionCache) {
            return this.versionCache;
        }
        
        try {
            this.versionCache = readFileSync(
                join(__dirname, "../", "../", "version"), 
                "utf-8"
            ).trim();
            return this.versionCache;
        } catch (error) {
            this.logger.error(`Failed to read version file: ${(error as Error).message}`);
            return "0.0.0";
        }
    }

    /** Downloads the new version, checks it and opens it. Throws when any of that fails. */
    public static async install(): Promise<void> {
        const asset = this.findAsset((await this.getLatestRelease()).assets);
        if (!asset) throw new Error("Could not find a valid download for your Operating System.");
        this.logger.info(`Downloading update: ${asset.name}...`);
        const filePath = join(app.getPath("downloads"), basename(asset.name));

        const response = await net.fetch(asset.browser_download_url);
        if (!response.ok) throw new Error(`Download failed: ${response.statusText}`);
        const buffer = Buffer.from(await response.arrayBuffer());
        // GitHub keeps each release file's sha256: an installer that doesn't match is never opened
        const sha = "sha256:" + createHash("sha256").update(buffer).digest("hex");
        if (!asset.digest || asset.digest !== sha) throw new Error(`${asset.name} didn't match its published checksum.`);
        writeFileSync(filePath, buffer);
        this.logger.info(`Download complete: ${filePath}`);

        if (asset.name.includes("Setup") || asset.name.endsWith(".dmg")) shell.openPath(filePath);
        else shell.showItemInFolder(filePath);
    }

    // The download for this computer among a release's files
    private static findAsset(assets: { name: string, browser_download_url: string, digest?: string }[]) {
        const arm = process.arch === "arm64";
        if (process.platform === "win32") {
            return assets.find((a) => a.name.includes("Setup") && a.name.endsWith(".exe"))
                || assets.find((a) => a.name.endsWith(".exe"));
        }
        if (process.platform === "darwin") return assets.find((a) => a.name.includes("arm64") === arm && a.name.endsWith(".dmg"));
        if (process.platform === "linux") return assets.find((a) => a.name.includes("arm64") === arm && a.name.endsWith(".AppImage"));
        return undefined;
    }
}

export default Updater;
