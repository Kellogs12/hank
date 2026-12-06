import { ipcMain } from 'electron';
import PluginOption from '../../interfaces/PluginSettingSchema';
import { ENHANCED_PLUGINS_API, FILE_EXTENSIONS } from '../../constants';
import Properties from '../../core/Properties';
import logger from '../../utils/logger';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { basename } from 'path';

const registeredPluginSchemas: Record<string, PluginOption[]> = {};

// The name comes from the page: a plain file name only, so "../x" can't write outside the plugins folder
const badName = (name: unknown) => typeof name !== 'string' || !name || basename(name) !== name;
const refuse = (name: unknown) => {
    logger.error(`Refused plugin settings for an invalid name: ${String(name)}`);
    return Promise.reject(new Error("Invalid plugin file name."));
};

// A config cut short (a crash mid-save) is put aside as .bad and starts over, instead of failing every read
function readConfig(pluginFileName: string): Record<string, any> {
    const file = `${Properties.pluginsPath}//${pluginFileName}${FILE_EXTENSIONS.PLUGIN_CONFIG}`;
    try {
        return JSON.parse(readFileSync(file, 'utf-8')) || {};
    } catch (err) {
        logger.error(`Unreadable config for plugin ${pluginFileName}, starting over: ${(err as Error).message}`);
        try { renameSync(file, `${file}.bad`); } catch { /* already gone */ }
        return {};
    }
}

// Written whole or not at all: a new file, then swapped in
function writeConfig(pluginFileName: string, config: Record<string, any>) {
    const file = `${Properties.pluginsPath}//${pluginFileName}${FILE_EXTENSIONS.PLUGIN_CONFIG}`;
    writeFileSync(`${file}.tmp`, JSON.stringify(config, null, 2));
    renameSync(`${file}.tmp`, file);
}

export function setupPluginSettingsAPI() {
    ipcMain.handle(ENHANCED_PLUGINS_API.GET_SETTING, (_, pluginFileName, key) => {
        if (badName(pluginFileName)) return refuse(pluginFileName);
        let configFileExists = existsSync(`${Properties.pluginsPath}//${pluginFileName}${FILE_EXTENSIONS.PLUGIN_CONFIG}`);
        if(!configFileExists) {
            logger.warn(`No config found for plugin ${pluginFileName}`);
            writeFileSync(`${Properties.pluginsPath}//${pluginFileName}${FILE_EXTENSIONS.PLUGIN_CONFIG}`, JSON.stringify({}));
            return Promise.reject(new Error(`No config found (${pluginFileName}${FILE_EXTENSIONS.PLUGIN_CONFIG})!`));
        }

        return readConfig(pluginFileName)[key] ?? null;
    });

    ipcMain.handle(ENHANCED_PLUGINS_API.GET_SETTINGS, (_, pluginFileName) => {
        if (badName(pluginFileName)) return refuse(pluginFileName);
        let configFileExists = existsSync(`${Properties.pluginsPath}//${pluginFileName}${FILE_EXTENSIONS.PLUGIN_CONFIG}`);
        if(!configFileExists) {
            logger.warn(`No config found for plugin ${pluginFileName}`);
            writeFileSync(`${Properties.pluginsPath}//${pluginFileName}${FILE_EXTENSIONS.PLUGIN_CONFIG}`, JSON.stringify({}));
            return Promise.reject(new Error(`No config found (${pluginFileName}${FILE_EXTENSIONS.PLUGIN_CONFIG})!`));
        }

        return readConfig(pluginFileName);
    });

    ipcMain.handle(ENHANCED_PLUGINS_API.SAVE_SETTING, (event, pluginFileName, key, value) => {
        if (badName(pluginFileName) || typeof key !== 'string') return false;

        let configFileExists = existsSync(`${Properties.pluginsPath}//${pluginFileName}${FILE_EXTENSIONS.PLUGIN_CONFIG}`);
        if(!configFileExists) {
            logger.info(`No config found for plugin ${pluginFileName}. Creating new config file with setting ${key}.`);
            writeFileSync(`${Properties.pluginsPath}//${pluginFileName}${FILE_EXTENSIONS.PLUGIN_CONFIG}`, JSON.stringify({}));
        }

        const jsonConfig = readConfig(pluginFileName);
        jsonConfig[key] = value;
        writeConfig(pluginFileName, jsonConfig);

        const channel = `${ENHANCED_PLUGINS_API.ON_SETTINGS_SAVED}:${pluginFileName}`;
        event.sender.send(channel, jsonConfig);

        return true;
    });

    ipcMain.handle(ENHANCED_PLUGINS_API.REGISTER_SETTINGS, (_, pluginFileName, pluginSchema) => {
        if (badName(pluginFileName) || !Array.isArray(pluginSchema)) {
            logger.error("Invalid plugin options schema received. Expected an array of options.");
            return Promise.reject(new Error("Invalid plugin options schema. Ensure it follows the correct structure."));
        }

        let pluginFile = existsSync(`${Properties.pluginsPath}//${pluginFileName}${FILE_EXTENSIONS.PLUGIN}`);
        if(!pluginFile) {
            logger.error(`Plugin file not found for registering options: ${pluginFileName}${FILE_EXTENSIONS.PLUGIN}`);
            return Promise.reject(new Error("Plugin file not found."));
        }

        let configFileExists = existsSync(`${Properties.pluginsPath}//${pluginFileName}${FILE_EXTENSIONS.PLUGIN_CONFIG}`);
        if(!configFileExists) {
            logger.info(`No config found for plugin ${pluginFileName}. Creating new config file.`);
            writeFileSync(`${Properties.pluginsPath}//${pluginFileName}${FILE_EXTENSIONS.PLUGIN_CONFIG}`, JSON.stringify({}));
        }
        
        if(registeredPluginSchemas[pluginFileName]) {
            return Promise.reject(`Plugin ${pluginFileName} already has a settings schema registered!`);
        }

        registeredPluginSchemas[pluginFileName] = pluginSchema;
        logger.info(`Registered options for plugin ${pluginFileName}: ${JSON.stringify(pluginSchema)}`);
        
        return true;
    });

    ipcMain.handle(ENHANCED_PLUGINS_API.CLEAR_REGISTERED_SETTINGS, (_, pluginFileName) => {
        if(registeredPluginSchemas[pluginFileName]) {
            delete registeredPluginSchemas[pluginFileName];
            return true;
        }

        return false;
    });

    ipcMain.handle(ENHANCED_PLUGINS_API.GET_REGISTERED_SETTINGS, (_, pluginFileName) => {
        if (typeof pluginFileName !== 'string') {
            logger.error("Invalid plugin file name received for getting options.");
            return Promise.reject("Invalid plugin file name.");
        }
        
        return registeredPluginSchemas[pluginFileName] || null;
    });
}