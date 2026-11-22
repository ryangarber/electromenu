import type { MenuMode, SerializedMenuItem, SupportedOS } from "./types.ts";

export const MENU_STATE_MESSAGE = "electromenu:state";
export const MENU_READY_MESSAGE = "electromenu:ready";
export const MENU_SELECT_MESSAGE = "electromenu:select";

/** Where Electron's preload exposes its channel, and where `<electromenu-bar>` looks for one. */
export const MENU_CHANNEL_GLOBAL = "electromenu";

export type MenuStatePayload = {
	version: number;
	os: SupportedOS;
	mode: MenuMode;
	items: SerializedMenuItem[];
};

export type MenuSelectPayload = {
	version: number;
	path: number[];
	/** Set by channels that know their window, like Electrobun's. */
	windowId?: number;
};

/**
 * How a webview talks to the main process: `electrobunChannel(rpc)` from
 * `electromenu/electrobun/webview`, or the one Electron's preload exposes.
 */
export interface MenuChannel {
	send(message: string, payload: unknown): unknown;
	/** Returns a function that removes the listener. */
	on(message: string, listener: (payload: unknown) => void): () => void;
}

export function isMenuChannel(value: unknown): value is MenuChannel {
	return (
		typeof value === "object" &&
		value !== null &&
		typeof (value as MenuChannel).send === "function" &&
		typeof (value as MenuChannel).on === "function"
	);
}
