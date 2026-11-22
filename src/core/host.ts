import type { SupportedOS } from "../shared/types.ts";
import type { NativeMenuItem } from "./native.ts";

/** What built-in roles do to a window. Electron's `BrowserWindow` has the required methods. */
export interface MenuWindowControls {
	close(): void;
	hide(): void;
	minimize(): void;
	maximize(): void;
	unmaximize(): void;
	isMaximized(): boolean;
	setFullScreen(fullScreen: boolean): void;
	isFullScreen(): boolean;
	reload?(ignoreCache: boolean): void;
	toggleDevTools?(): void;
	/** Chromium's zoom levels: 0 is 100%, and each step of 1 scales by 1.2. */
	getZoomLevel?(): number;
	setZoomLevel?(level: number): void;
}

/** A webview's link to the main process, as seen from the main process. */
export interface MenuConnection<W> {
	/** Identifies the webview, so attaching it twice is a no-op. */
	readonly key: object;
	send(message: string, payload: unknown): void;
	/** `window` is the webview's window when the host knows it. */
	on(
		message: string,
		listener: (payload: unknown, window: W | undefined) => void,
	): () => void;
	/** Detaches the menu when the webview goes away. */
	onClose?(listener: () => void): () => void;
}

export type AboutOptions = {
	title: string;
	message: string;
	detail: string;
};

/**
 * The runtime a menu runs in. `electromenu/electron` and
 * `electromenu/electrobun` provide one; implement it to support another.
 * `W` is the runtime's window type and `T` what `attach` accepts.
 */
export interface MenuHost<W = unknown, T = unknown> {
	/** Overrides the OS detected from `process.platform`. */
	readonly os?: SupportedOS;
	/** Roles the runtime's native menu performs itself on `os`. */
	nativeRoles(os: SupportedOS): ReadonlySet<string>;
	/**
	 * Installs the native application menu, or removes it when `items` is
	 * empty. Report clicks on items with an `id` to `onClick`.
	 */
	setNativeMenu(
		items: NativeMenuItem[],
		context: {
			os: SupportedOS;
			onClick: (id: number, window: W | undefined) => void;
		},
	): void;
	focusedWindow(): W | undefined;
	controls(window: W): MenuWindowControls | undefined;
	quit(): void;
	showAbout(options: AboutOptions): void;
	/** Links a webview to the menu; `undefined` when `target` isn't one. */
	connect(target: T): MenuConnection<W> | undefined;
	dispose?(): void;
}
