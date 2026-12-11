import { STORAGE_KEYS } from '../../constants';
import Helpers from '../../utils/Helpers';
import { getLogger } from '../../utils/logger';

const logger = getLogger("ExternalPlayerSetting");

// Runs in the page. No backslashes or backticks: Helpers._eval passes this through a template string.
const SET_PLAYER_TYPE = (player: string) => `(async () => {
    const ctx = await core.getState("ctx");
    const settings = ctx && ctx.profile && ctx.profile.settings;
    if (!settings) return false;
    core.dispatch({ action: "Ctx", args: { action: "UpdateSettings", args: { ...settings, playerType: "${player}" } } });
    return true;
})()`;

// Hank's own External Player menu is gone: Stremio's Settings → Player → "Play in external player"
// is the one setting now (the plugin adds VLC and mpv to it). A player picked in the old menu is
// moved there once, so streams keep opening where they did.
export async function moveExternalPlayerSetting(): Promise<void> {
    const own = localStorage.getItem(STORAGE_KEYS.EXTERNAL_PLAYER);
    if (own === null) return;
    if (own === 'vlc' || own === 'mpv') {
        const moved = await Helpers._eval(SET_PLAYER_TYPE(own)).catch(() => false);
        if (moved !== true) return; // tried again at the next start
        logger.info(`External player ${own} moved to Stremio's "Play in external player"`);
        Helpers.createToast("extPlayerMoved", "External player", `Streams still open in ${own === 'vlc' ? 'VLC' : 'mpv'}. Change it in Settings → Player → Play in external player.`, "info", 10000);
    }
    localStorage.removeItem(STORAGE_KEYS.EXTERNAL_PLAYER);
}
