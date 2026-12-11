import { fork, execSync, execFileSync } from "child_process";
import * as unzipper from "unzipper";
import { createWriteStream, existsSync, mkdirSync, chmodSync, unlinkSync, readFileSync, writeFileSync, renameSync } from "fs";
import { basename, join } from "path";
import { getLogger } from "./logger";
import Properties from "../core/Properties";
import https from "https";
import { shell } from "electron";
import { createHash } from "crypto";
import { DOWNLOAD_SHA256, FFMPEG_URLS, MACOS_FFPROBE_URLS, SERVER_JS_SHA256, SERVER_JS_URL, SERVER_JS_VERSION } from "../constants";

class StreamingServer {
    private static logger = getLogger("StreamingServer");

    // Use config directory instead of executable directory for cross-platform compatibility (especially AppImage)
    private static streamingServerDir = join(Properties.enhancedPath, "streamingserver");
    private static serverScriptPath = join(this.streamingServerDir, "server.js");
    private static logFilePath = join(Properties.enhancedPath, "stremio-server.log");
    private static hideWindowsPath = join(this.streamingServerDir, "dxbi-hide-windows.js");

    // dx.bi is a GUI app without a console, so on Windows every console program server.js starts
    // (ffmpeg, ffprobe, wmic, powershell for Local Files) opened a terminal window that flashed and closed.
    // server.js never passes windowsHide, so this is loaded with --require to default it on.
    private static readonly HIDE_WINDOWS_JS = `"use strict";
const cp = require("child_process");
for (const name of ["spawn", "spawnSync", "execFile", "execFileSync", "exec", "execSync"]) {
    const original = cp[name];
    cp[name] = function (file, ...rest) {
        // spawn/execFile take an args array before the options
        const at = Array.isArray(rest[0]) || (rest[0] == null && rest.length > 1) ? 1 : 0;
        const options = rest[at];
        if (options && typeof options === "object") rest[at] = { ...options, windowsHide: true };
        else if (options == null) rest[at] = { windowsHide: true };
        else rest.splice(at, 0, { windowsHide: true }); // a callback where the options would be
        return original.call(this, file, ...rest);
    };
}
`;

    private static getFFmpegUrl(): string {
        const platform =
            process.platform === "win32" || process.platform === "darwin"
                ? process.platform
                : "linux";

        if (process.arch !== "x64" && process.arch !== "arm64") throw new Error(`Unsupported architecture: ${process.arch}`);

        return FFMPEG_URLS[platform][process.arch];
    }

    private static getMacOSFFprobeUrl(): string {
        if (process.arch !== "x64" && process.arch !== "arm64") throw new Error(`Unsupported architecture: ${process.arch}`);
        return MACOS_FFPROBE_URLS[process.arch];
    }

    // Get the directory where server.js should be placed
    public static getStreamingServerDir(): string {
        return this.streamingServerDir;
    }

    // Check if server.js exists
    /** server.js is there and is the pinned file (one put there by hand must match too) */
    public static serverJsExists(): boolean {
        return existsSync(this.serverScriptPath) && this.serverJsVerified();
    }

    private static sha256Of(path: string): string {
        return createHash("sha256").update(readFileSync(path)).digest("hex");
    }

    // server.js runs with full access to the computer: only the exact pinned file is ever started
    private static serverJsVerified(): boolean {
        try {
            if (this.sha256Of(this.serverScriptPath) === SERVER_JS_SHA256) return true;
            this.logger.error(`server.js in ${this.streamingServerDir} isn't Stremio's server.js ${SERVER_JS_VERSION} (its sha256 doesn't match): it won't be started.`);
        } catch (error) {
            this.logger.error(`Couldn't read server.js to check it: ${error}`);
        }
        return false;
    }

    // Open the streaming server directory in the file manager
    public static openStreamingServerDir(): void {
        if (!existsSync(this.streamingServerDir)) {
            mkdirSync(this.streamingServerDir, { recursive: true });
        }
        shell.openPath(this.streamingServerDir);
    }

    private static systemBinaryCache = new Map<string, string | null>();

    // Check if system ffmpeg/ffprobe are available and working
    private static getSystemBinaryPath(binary: string): string | null {
        if (this.systemBinaryCache.has(binary)) return this.systemBinaryCache.get(binary)!;
        let found: string | null = null;
        try {
            // cmd.exe has no `which`; `where` lists every match, the first one is what runs
            const lookup = process.platform === "win32" ? `where ${binary}` : `which ${binary}`;
            const result = execSync(lookup, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
            const path = result.split(/\r?\n/)[0].trim();
            if (path && existsSync(path)) {
                if (this.canRun(path)) {
                    this.logger.info(`Found system ${binary} at: ${path}`);
                    found = path;
                } else {
                    this.logger.warn(`Ignoring system ${binary} at ${path}: it doesn't start.`);
                }
            }
        } catch {
            // lookup failed, binary not found
        }
        this.systemBinaryCache.set(binary, found);
        return found;
    }

    // An incomplete copy (e.g. a shared build without its DLLs) exists but can't start
    public static canRun(binaryPath: string): boolean {
        try {
            execFileSync(binaryPath, ["-version"], { stdio: "ignore", timeout: 10000, windowsHide: true });
            return true;
        } catch {
            return false;
        }
    }

    // Get the best available ffmpeg path (prefer system, fallback to downloaded)
    public static getFFmpegPath(): string {
        // First, try system ffmpeg
        const systemFFmpeg = this.getSystemBinaryPath("ffmpeg");
        if (systemFFmpeg) {
            return systemFFmpeg;
        }

        // Fall back to downloaded version
        const downloadedPath = process.platform == "win32"
            ? join(this.streamingServerDir, "ffmpeg.exe")
            : join(this.streamingServerDir, "ffmpeg");
        return downloadedPath;
    }

    // Get the best available ffprobe path (prefer system, fallback to downloaded)
    public static getFFprobePath(): string {
        // First, try system ffprobe
        const systemFFprobe = this.getSystemBinaryPath("ffprobe");
        if (systemFFprobe) {
            return systemFFprobe;
        }

        // Fall back to downloaded version
        const downloadedPath = process.platform == "win32"
            ? join(this.streamingServerDir, "ffprobe.exe")
            : join(this.streamingServerDir, "ffprobe");
        return downloadedPath;
    }

    /**
     * Downloads [url] to [dest]. With [pinned], the file must match its sha256 in DOWNLOAD_SHA256 or
     * it's deleted and this fails (a URL with no pin is refused). Stremio Service's installer isn't
     * pinned here: it's checked against GitHub's own checksum for it (StremioService.ts).
     */
    public static async downloadFile(url: string, dest: string, pinned = false): Promise<void> {
        const expected = pinned ? DOWNLOAD_SHA256[url] : "";
        if (pinned && !expected) throw new Error(`${url} has no pinned sha256: not downloading it`);
        const hash = createHash("sha256");
        await new Promise<void>((resolve, reject) => {
            const file = createWriteStream(dest);

            const request = (downloadUrl: string) => {
                // no data for 30 s ends it, so a stalled connection can't hold up the streaming server
                const req = https.get(downloadUrl, { headers: { "User-Agent": "dxbi" } }, (res) => {
                    // Handle redirects (GitHub releases use redirects)
                    if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
                        const redirectUrl = new URL(res.headers.location, downloadUrl).toString();
                        this.logger.info(`Following redirect to: ${redirectUrl}`);
                        request(redirectUrl);
                        return;
                    }

                    if (res.statusCode !== 200) {
                        file.close();
                        reject(new Error(`Failed to download ${url}: HTTP ${res.statusCode}`));
                        return;
                    }

                    res.on("data", (chunk) => hash.update(chunk));
                    res.pipe(file);
                    file.on("finish", () => {
                        file.close(() => resolve());
                    });
                    res.on("error", (err) => {
                        file.close();
                        reject(err);
                    });
                }).on("error", (err) => {
                    file.close();
                    reject(err);
                });
                req.setTimeout(30000, () => req.destroy(new Error(`Download of ${url} stalled`)));
            };

            request(url);
        });
        const got = hash.digest("hex");
        if (pinned && got !== expected) {
            try { unlinkSync(dest); } catch { /* already gone */ }
            throw new Error(`${url} didn't match its pinned sha256 (expected ${expected}, got ${got}): the file on the server changed, so it isn't used`);
        }
    }

    // Downloads ffmpeg and ffprobe into targetDir (dx.bi's own streaming server folder by default)
    public static async downloadAndExtractFFmpeg(targetDir: string = this.streamingServerDir): Promise<boolean> {
        const archiveUrl = this.getFFmpegUrl();
        const archivePath = join(targetDir, (process.platform == "win32" || process.platform == "darwin") ? "ffmpeg-release.zip" : "ffmpeg-release.tar.xz");

        const ffmpegPath = process.platform == "win32"
            ? join(targetDir, "ffmpeg.exe")
            : join(targetDir, "ffmpeg");
        const ffprobePath = process.platform == "win32"
            ? join(targetDir, "ffprobe.exe")
            : join(targetDir, "ffprobe");

        try {
            this.logger.info(`Downloading FFmpeg from ${archiveUrl}...`);
            await this.downloadFile(archiveUrl, archivePath, true);
            this.logger.info("FFmpeg archive downloaded. Extracting...");

            if (process.platform === "linux") {
                // Extract tar.xz archive
                // First, list contents to find the directory name
                const listOutput = execSync(`tar -tf "${archivePath}" | head -1`, { encoding: "utf8" });
                const extractDir = listOutput.trim().split("/")[0];

                // Extract the archive
                execSync(`tar -xf "${archivePath}" -C "${targetDir}"`, { encoding: "utf8" });

                // Move ffmpeg and ffprobe to the streamingserver directory
                // (BtbN's builds keep the programs in bin/)
                const extractedDir = join(targetDir, extractDir);
                const binDir = existsSync(join(extractedDir, "bin", "ffmpeg")) ? join(extractedDir, "bin") : extractedDir;
                renameSync(join(binDir, "ffmpeg"), ffmpegPath);
                renameSync(join(binDir, "ffprobe"), ffprobePath);

                // Set executable permissions
                chmodSync(ffmpegPath, 0o755);
                chmodSync(ffprobePath, 0o755);

                // Cleanup: remove extracted directory and archive
                execSync(`rm -rf "${extractedDir}"`, { encoding: "utf8" });
                unlinkSync(archivePath);

                this.logger.info("FFmpeg and FFprobe extracted successfully.");
                return true;
            } else if (process.platform === "darwin") {
                // Handle macOS zip file
                execSync(`unzip -o "${archivePath}" -d "${targetDir}"`, { encoding: "utf8" });
                chmodSync(ffmpegPath, 0o755);
                unlinkSync(archivePath);

                this.logger.info(`FFmpeg extracted successfully. Downloading FFprobe from ${this.getMacOSFFprobeUrl()}...`);

                const ffprobeArchivePath = join(targetDir, "ffprobe-release.zip");
                await this.downloadFile(this.getMacOSFFprobeUrl(), ffprobeArchivePath, true);
                this.logger.info("FFprobe archive downloaded. Extracting...");
                
                // Extract ffprobe
                execSync(`unzip -o "${ffprobeArchivePath}" -d "${targetDir}"`, { encoding: "utf8" });
                chmodSync(ffprobePath, 0o755);
                unlinkSync(ffprobeArchivePath);
                return true;
            } else if (process.platform === "win32") {
                // Handle Windows zip file natively to avoid PowerShell module issues
                const fs = require('fs');
                await new Promise<void>((resolve, reject) => {
                    fs.createReadStream(archivePath)
                        .pipe(unzipper.Extract({ path: targetDir }))
                        .on('close', resolve)
                        .on('error', reject);
                });
                
                // The archive unpacks into a folder named like the archive (win64 or winarm64 build)
                const extDir = join(targetDir, basename(new URL(archiveUrl).pathname, ".zip"));
                const ffmpegSource = join(extDir, "bin", "ffmpeg.exe");
                const ffprobeSource = join(extDir, "bin", "ffprobe.exe");
                const extracted = fs.existsSync(ffmpegSource) && fs.existsSync(ffprobeSource);

                if (extracted) {
                    fs.renameSync(ffmpegSource, ffmpegPath);
                    fs.renameSync(ffprobeSource, ffprobePath);
                } else {
                    this.logger.error(`FFmpeg archive didn't contain ${ffmpegSource} and ${ffprobeSource}.`);
                }
                
                if (fs.existsSync(extDir)) {
                    fs.rmSync(extDir, { recursive: true, force: true });
                }

                unlinkSync(archivePath);
                return extracted;
            }

            return false;
        } catch (error) {
            this.logger.error(`Failed to download/extract FFmpeg: ${error}`);
            // Cleanup on failure
            if (existsSync(archivePath)) {
                try { unlinkSync(archivePath); } catch {}
            }
            return false;
        }
    }

    public static async ensureStreamingServerFiles(): Promise<"ready" | "missing_server_js" | "missing_ffmpeg"> {
        try {
            // Create directory if it doesn't exist
            if (!existsSync(this.streamingServerDir)) {
                this.logger.info(`Creating streaming server directory: ${this.streamingServerDir}`);
                mkdirSync(this.streamingServerDir, { recursive: true });
            }

            // server.js is downloaded by checkServerJsUpdate(); still missing (or not the pinned file) means that failed
            if (!this.serverJsExists()) {
                this.logger.warn("server.js is missing or isn't the pinned version (the download failed). Showing the manual steps.");
                return "missing_server_js";
            }

            // Check if we need to download ffmpeg/ffprobe
            // Only download if system versions are not available
            const systemFFmpeg = this.getSystemBinaryPath("ffmpeg");
            const systemFFprobe = this.getSystemBinaryPath("ffprobe");

            if (systemFFmpeg && systemFFprobe) {
                this.logger.info("Using system ffmpeg and ffprobe.");
            } else {
                // Need to download ffmpeg binaries
                const downloadedFFmpeg = process.platform == "win32"
                    ? join(this.streamingServerDir, "ffmpeg.exe")
                    : join(this.streamingServerDir, "ffmpeg");
                const downloadedFFprobe = process.platform == "win32"
                    ? join(this.streamingServerDir, "ffprobe.exe")
                    : join(this.streamingServerDir, "ffprobe");

                if (!existsSync(downloadedFFmpeg) || !existsSync(downloadedFFprobe)) {
                    this.logger.info("System ffmpeg/ffprobe not found. Downloading...");
                    const success = await this.downloadAndExtractFFmpeg();
                    if (!success) {
                        this.logger.error("Failed to download FFmpeg binaries and system ffmpeg not available.");
                        return "missing_ffmpeg";
                    }
                }
            }

            this.logger.info("All streaming server files are ready.");
            return "ready";

        } catch (error) {
            this.logger.error(`Failed to ensure streaming server files: ${error}`);
            return "missing_ffmpeg";
        }
    }

    // Keeps Stremio's streaming server (server.js) present by itself: the pinned version, checked
    // against its sha256. It no longer follows stremio-service's master branch: whatever was pushed
    // there would have run on every computer with no check. A newer version is a change in constants.
    public static async checkServerJsUpdate(): Promise<void> {
        const currentVersionPath = join(this.streamingServerDir, "version.txt");
        if (existsSync(this.serverScriptPath) && this.serverJsVerified()) {
            this.logger.info(`server.js is ${SERVER_JS_VERSION}, as pinned`);
            return;
        }

        try {
            if (!existsSync(this.streamingServerDir)) mkdirSync(this.streamingServerDir, { recursive: true });
            const partial = this.serverScriptPath + ".download";
            this.logger.info(`Downloading server.js ${SERVER_JS_VERSION} from ${SERVER_JS_URL}...`);
            // (checked against its sha256 before it's put in place)
            await this.downloadFile(SERVER_JS_URL, partial, true);
            renameSync(partial, this.serverScriptPath);
            writeFileSync(currentVersionPath, SERVER_JS_VERSION, "utf8");
            this.logger.info(`server.js ${SERVER_JS_VERSION} is ready.`);
        } catch (error) {
            // A missing or unverified one falls back to the manual steps
            this.logger.error("Failed to download server.js: " + error);
            try { unlinkSync(this.serverScriptPath + ".download"); } catch {}
        }
    }

    public static start() {
        if (!existsSync(this.streamingServerDir)) {
            this.logger.warn(`Streaming server directory not found, creating: ${this.streamingServerDir}.`);
            mkdirSync(this.streamingServerDir);
        }

        if (!existsSync(this.serverScriptPath)) {
            this.logger.error("Server script not found: " + this.serverScriptPath);
            process.exit(1);
        }
        // checked again right before it runs: a file changed since the check above never starts
        if (!this.serverJsVerified()) return;

        const ffmpegPath = this.getFFmpegPath();
        const ffprobePath = this.getFFprobePath();

        if (!existsSync(ffmpegPath)) {
            this.logger.error(`FFmpeg not found: ${ffmpegPath}`);
        }

        if (!existsSync(ffprobePath)) {
            this.logger.error(`FFprobe not found: ${ffprobePath}`);
        }

        this.logger.info(`Using FFmpeg: ${ffmpegPath}`);
        this.logger.info(`Using FFprobe: ${ffprobePath}`);

        // replaced on every start, like mpv.log: appended, it only ever grew
        const logStream = createWriteStream(this.logFilePath, { flags: "w" });

        const execArgv: string[] = [];
        if (process.platform === "win32") {
            try {
                writeFileSync(this.hideWindowsPath, StreamingServer.HIDE_WINDOWS_JS, "utf8");
                execArgv.push("--require", this.hideWindowsPath);
            } catch (error) {
                this.logger.warn("Couldn't write the hidden-window helper: " + error);
            }
        }

        setTimeout(() => {
            const child = fork(this.serverScriptPath, [], {
                stdio: ["ignore", "pipe", "pipe", "ipc"],
                execArgv,
                env: {
                    ...process.env,
                    FFMPEG_BIN: ffmpegPath,
                    FFPROBE_BIN: ffprobePath,
                },
            });

            if (child.stdout) child.stdout.pipe(logStream);
            if (child.stderr) child.stderr.pipe(logStream);

            this.logger.info("Streaming server started with PID: " + child.pid);

            process.on("exit", () => {
                this.logger.info("Shutting down streaming server...");
                logStream.end();
                if (child && !child.killed) child.kill("SIGINT");
            });
        }, 0);
    }
}

export default StreamingServer;
