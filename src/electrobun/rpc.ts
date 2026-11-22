/**
 * The subset of an Electrobun RPC instance (from `BrowserView.defineRPC` or
 * `Electroview.defineRPC`) used to sync the menu. Menu messages are sent
 * outside your schema, so any RPC instance is accepted.
 */
export interface MenuRPC {
	send: (...args: never[]) => unknown;
	addMessageListener: (...args: never[]) => unknown;
	removeMessageListener: (...args: never[]) => unknown;
}

export type UntypedRPC = {
	send(message: string, payload?: unknown): unknown;
	addMessageListener(
		message: string,
		listener: (payload: unknown) => void,
	): void;
	removeMessageListener(
		message: string,
		listener: (payload: unknown) => void,
	): void;
};

export function isRPC(target: unknown): target is MenuRPC {
	return (
		typeof target === "object" &&
		target !== null &&
		typeof (target as MenuRPC).send === "function" &&
		typeof (target as MenuRPC).addMessageListener === "function" &&
		typeof (target as MenuRPC).removeMessageListener === "function"
	);
}
