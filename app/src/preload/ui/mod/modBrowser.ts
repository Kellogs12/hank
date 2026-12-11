import ModManager from "../../../core/ModManager";
import Helpers from "../../../utils/Helpers";
import { getModsTabTemplate } from "../../../components/marketplace-tab/marketplaceTab";
import { getModItemTemplate } from "../../../components/marketplace-item/marketplaceItem";
import { getBackButton } from "../../../components/back-btn/backBtn";
import { SELECTORS, CLASSES } from "../../../constants";
import { modController } from "./modController";

export function setupBrowseModsButton(): void {
    Helpers.waitForElm('#browsePluginsThemesBtn').then(() => {
        const btn = document.getElementById("browsePluginsThemesBtn");
        btn?.addEventListener("click", browseMods);
    }).catch(() => {});
}

function setupSearchBar(): void {
    const searchInput = document.querySelector(SELECTORS.SEARCH_INPUT) as HTMLInputElement;
    const addonsContainer = document.querySelector(SELECTORS.ADDONS_LIST_CONTAINER);
    
    if (!searchInput || !addonsContainer) return;
    
    searchInput.addEventListener("input", () => {
        const filter = searchInput.value.trim().toLowerCase();
        const modItems = addonsContainer.querySelectorAll(SELECTORS.ADDON_CONTAINER);
        
        modItems.forEach((item) => {
            const name = item.querySelector(SELECTORS.NAME_CONTAINER)?.textContent?.toLowerCase() || "";
            const description = item.querySelector(SELECTORS.DESCRIPTION_ITEM)?.textContent?.toLowerCase() || "";
            const type = item.querySelector(SELECTORS.TYPES_CONTAINER)?.textContent?.toLowerCase() || "";
            
            const match = name.includes(filter) || description.includes(filter) || type.includes(filter);
            (item as HTMLElement).style.display = match ? "" : "none";
        });
    });
}

export async function browseMods(): Promise<void> {
    const settingsContent = document.querySelector(SELECTORS.SETTINGS_CONTENT);
    if (!settingsContent) return;
    
    settingsContent.innerHTML = getModsTabTemplate();
    const mods = await ModManager.fetchMods();
    const modsList = document.getElementById("mods-list");
    if (!modsList) return;
    
    // Each button is wired to its own registry entry here. The link and the install state are never
    // read back from the button: the page can edit its attributes, and a link it chose would be
    // downloaded into the mods folder (or a name it chose deleted).
    const items = [
        ...(mods.plugins as any[]).map((mod) => ({ mod, type: "plugin" as const, label: "Plugin" as const })),
        ...(mods.themes as any[]).map((mod) => ({ mod, type: "theme" as const, label: "Theme" as const })),
    ];
    for (const { mod, type, label } of items) {
        const link = String(mod?.download || "");
        const fileName = Helpers.getFileNameFromUrl(link);
        let installed = type === "plugin" ? ModManager.isPluginInstalled(fileName) : ModManager.isThemeInstalled(fileName);
        const template = await getModItemTemplate(mod, label, installed);
        modsList.insertAdjacentHTML("beforeend", template);
        const btn = modsList.lastElementChild?.querySelector(".modActionBtn");
        if (!btn || !link) continue;

        btn.addEventListener("click", async () => {
            if (!installed) {
                try {
                    await ModManager.downloadMod(link, type);
                } catch (err) {
                    console.error(`Couldn't install ${link}: ${(err as Error).message}`);
                    return; // the button stays "Install"
                }
                installed = true;
                btn.classList.remove(CLASSES.INSTALL_BUTTON);
                btn.classList.add(CLASSES.UNINSTALL_BUTTON);
                btn.setAttribute("title", "Uninstall");
                if (btn.childNodes[1]) btn.childNodes[1].textContent = "Uninstall";
            } else {
                modController.removeModUI(fileName, type);
                installed = false;
                btn.classList.remove(CLASSES.UNINSTALL_BUTTON);
                btn.classList.add(CLASSES.INSTALL_BUTTON);
                btn.setAttribute("title", "Install");
                if (btn.childNodes[1]) btn.childNodes[1].textContent = "Install";
            }
        });
    }
    
    setupSearchBar();
    
    const horizontalNavs = document.querySelectorAll(SELECTORS.HORIZONTAL_NAV);
    if (horizontalNavs[1]) {
        horizontalNavs[1].innerHTML = getBackButton();
        document.getElementById("back-btn")?.addEventListener("click", () => {
            location.hash = '#/';
            setTimeout(() => location.hash = '#/settings', 0);
        });
    }
}