import { contextBridge, ipcRenderer } from "electron";
import {
	MENU_CHANNEL_GLOBAL,
	MENU_READY_MESSAGE,
	MENU_SELECT_MESSAGE,
	MENU_STATE_MESSAGE,
	type MenuChannel,
} from "../shared/protocol.ts";

// Only the menu's own messages cross the bridge.
const messages = new Set([
	MENU_STATE_MESSAGE,
	MENU_READY_MESSAGE,
	MENU_SELECT_MESSAGE,
]);

const channel: MenuChannel = {
	send(message, payload) {
		if (messages.has(message)) ipcRenderer.send(message, payload);
	},
	on(message, listener) {
		if (!messages.has(message)) return () => {};
		const wrapped = (_event: unknown, payload: unknown) => listener(payload);
		ipcRenderer.on(message, wrapped);
		return () => {
			ipcRenderer.removeListener(message, wrapped);
		};
	},
};

if (process.contextIsolated) {
	contextBridge.exposeInMainWorld(MENU_CHANNEL_GLOBAL, channel);
} else {
	(globalThis as Record<string, unknown>)[MENU_CHANNEL_GLOBAL] = channel;
}
