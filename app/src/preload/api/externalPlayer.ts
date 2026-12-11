import { ipcRenderer } from 'electron';
import { IPC_CHANNELS, STORAGE_KEYS } from '../../constants';
import { type ExternalPlayer } from '../../interfaces/ExternalPlayerTypes';
import { externalPlayerTracker } from '../ui/externalPlayerTracker';
import { discordTracker } from '../ui/discordTracker';
import PlaybackState from '../../utils/PlaybackState';

export const externalPlayerAPI = {
    // dx.bi's own External player setting and Stremio's "Play in external player" (in the plugin) both
    // open streams here, so both keep their progress
    // leavePlayer: go back from Stremio's player page, but only once the stream is found. Found after
    // going back, Stremio may already have let the stream go and its progress isn't kept.
    leavesPlayer: true,
    launchExternalPlayer: async (player: ExternalPlayer | 'iina', streamUrl: string, customPath?: string, leavePlayer = false): Promise<{ success: boolean; error?: string }> => {
        // IINA too: it's mpv inside and answers on mpv's socket (see externalPlayerController)
        const { found, options } = await externalPlayerTracker.prepare(streamUrl);
        // the Discord status shows what's open in the player, so read it before leaving
        const playing = localStorage.getItem(STORAGE_KEYS.DISCORD_RPC) === "true" ? await PlaybackState.getPlayerState().catch(() => null) : null;
        if (leavePlayer && location.hash.startsWith('#/player')) history.back();
        const result = await ipcRenderer.invoke(IPC_CHANNELS.LAUNCH_EXTERNAL_PLAYER, player, streamUrl, customPath, options) as { success: boolean; error?: string; tracked?: boolean };
        if (result.success && result.tracked && found) externalPlayerTracker.start(found);
        if (result.success) {
            discordTracker._externalPlayerActive = true;
            discordTracker.lastPlayerState = playing;
        }
        return { success: result.success, error: result.error };
    },
    getExternalPlayerPaths: (): Promise<{ vlc: string | null; mpv: string | null; iina: string | null }> => {
        return ipcRenderer.invoke(IPC_CHANNELS.GET_EXTERNAL_PLAYER_PATHS);
    },
};
