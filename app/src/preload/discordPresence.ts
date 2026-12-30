import { ipcRenderer } from "electron";
import { IPC_CHANNELS } from "../constants";

// The Discord status, through the main process (core/DiscordPresence.ts), which holds the connection
const send = (method: string, ...args: unknown[]) => ipcRenderer.send(IPC_CHANNELS.DISCORD, method, ...args);
// show what's on screen now (not a fake hashchange: that also re-ran the page's own navigation handlers)
ipcRenderer.on(IPC_CHANNELS.DISCORD_READY, () => window.dispatchEvent(new Event("dxbi-discord-ready")));

const DiscordPresence = {
    start: () => send("start"),
    stop: () => send("stop"),
    running: (): Promise<boolean> => ipcRenderer.invoke(IPC_CHANNELS.DISCORD_RUNNING),
    setPlaying: (details: string, state: string, startTimestamp: number, endTimestamp: number | undefined, imageKey: string | undefined) =>
        send("setPlaying", details, state, startTimestamp, endTimestamp, imageKey),
    setPaused: (details: string, state: string, imageKey: string | undefined) => send("setPaused", details, state, imageKey),
    setExploring: (details: string, imageKey: string | undefined) => send("setExploring", details, imageKey),
    setMainMenu: (menuName: string) => send("setMainMenu", menuName),

    /** "Show S1 E1" (anime from Kitsu has no seasons: "Show E1"); the status line shows this. */
    title(name: string, season?: number, episode?: number, kitsu = false): string {
        const ep = episode == null ? '' : kitsu || season == null ? ` E${episode}` : ` S${season} E${episode}`;
        // Discord allows 128 characters; shorten the name, never the episode
        const room = 128 - ep.length;
        return (name.length > room ? name.slice(0, room - 1).trimEnd() + '…' : name) + ep;
    },
};

export default DiscordPresence;
