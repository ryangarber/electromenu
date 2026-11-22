import { MENU_SELECT_MESSAGE, type MenuChannel } from "../shared/protocol.ts";
import type { MenuRPC, UntypedRPC } from "./rpc.ts";

export type { MenuRPC } from "./rpc.ts";

type ElectrobunGlobals = { __electrobunWindowId?: number };

/**
 * Connects `<electromenu-bar>` to the main process over an RPC instance from
 * `Electroview.defineRPC`, on messages outside your schema.
 *
 * ```ts
 * document.querySelector("electromenu-bar").channel = electrobunChannel(rpc);
 * ```
 */
export function electrobunChannel(rpc: MenuRPC): MenuChannel {
	const untyped = rpc as unknown as UntypedRPC;
	return {
		send(message, payload) {
			const windowId = (globalThis as ElectrobunGlobals).__electrobunWindowId;
			const body =
				message === MENU_SELECT_MESSAGE && typeof payload === "object"
					? { ...payload, windowId }
					: payload;
			return untyped.send(message, body);
		},
		on(message, listener) {
			untyped.addMessageListener(message, listener);
			return () => untyped.removeMessageListener(message, listener);
		},
	};
}
