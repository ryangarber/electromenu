import type {
	BrowserWindow,
	IpcMainEvent,
	Menu,
	MenuItemConstructorOptions,
	MessageBoxOptions,
	WebContents,
} from "electron";
import type { MenuConnection, MenuHost } from "../core/host.ts";
import {
	type CreateMenuOptions,
	createMenu as createHostMenu,
	type Electromenu,
	type MenuItems,
} from "../core/menu.ts";
import type { NativeMenuItem } from "../core/native.ts";
import { parseAccelerator } from "../shared/accelerator.ts";
import type { SupportedOS } from "../shared/types.ts";

export * from "../index.ts";

/** The parts of the `electron` module the menu uses: pass the module itself. */
export interface ElectronLike {
	app: { quit(): void };
	Menu: {
		buildFromTemplate(template: MenuItemConstructorOptions[]): Menu;
		setApplicationMenu(menu: Menu | null): void;
	};
	BrowserWindow: {
		getFocusedWindow(): BrowserWindow | null;
		fromWebContents(webContents: WebContents): BrowserWindow | null;
	};
	ipcMain: {
		on(
			channel: string,
			listener: (event: IpcMainEvent, ...args: unknown[]) => void,
		): unknown;
		removeListener(
			channel: string,
			listener: (event: IpcMainEvent, ...args: unknown[]) => void,
		): unknown;
	};
	dialog: { showMessageBox(options: MessageBoxOptions): Promise<unknown> };
}

/** A `BrowserWindow`, `WebContentsView` or `WebContents` whose page has an `<electromenu-bar>`. */
export type ElectronAttachTarget = WebContents | { webContents: WebContents };

const editRoles = [
	"undo",
	"redo",
	"cut",
	"copy",
	"paste",
	"pasteAndMatchStyle",
	"delete",
	"selectAll",
];

const macRoles = new Set([
	...editRoles,
	"startSpeaking",
	"stopSpeaking",
	"about",
	"quit",
	"hide",
	"hideOthers",
	"showAll",
	"minimize",
	"zoom",
	"close",
	"bringAllToFront",
	"toggleFullScreen",
	"reload",
	"forceReload",
	"toggleDevTools",
	"resetZoom",
	"zoomIn",
	"zoomOut",
]);

const otherRoles = new Set(editRoles);

/** Electron's names for roles it spells differently. */
const electronRoles: Record<string, string> = {
	showAll: "unhide",
	bringAllToFront: "front",
	toggleFullScreen: "togglefullscreen",
	windowMenu: "window",
	helpMenu: "help",
};

/**
 * Electron reads a key without modifiers literally; Electrobun, whose rules
 * menus follow, adds Cmd to it on macOS and Ctrl to a bare letter elsewhere.
 */
export function electronAccelerator(
	accelerator: string,
	os: SupportedOS,
): string {
	const parsed = parseAccelerator(accelerator);
	if (!parsed?.bare) return accelerator;
	if (os === "macos") return `Cmd+${accelerator}`;
	return /^[a-z]$/.test(parsed.key) ? `Ctrl+${accelerator}` : accelerator;
}

function toElectron(
	items: NativeMenuItem[],
	os: SupportedOS,
	onClick: (id: number, window: BrowserWindow | undefined) => void,
): MenuItemConstructorOptions[] {
	return items.map((item): MenuItemConstructorOptions => {
		if (item.type === "separator") return { type: "separator" };
		const { id, role, submenu, checked } = item;
		const checkable = checked !== undefined;
		return {
			label: item.label,
			type: submenu ? "submenu" : checkable ? "checkbox" : "normal",
			...(role
				? {
						role: (electronRoles[role] ??
							role) as MenuItemConstructorOptions["role"],
					}
				: {}),
			enabled: item.enabled,
			visible: item.visible,
			...(checkable ? { checked } : {}),
			...(item.tooltip ? { toolTip: item.tooltip } : {}),
			...(item.accelerator
				? { accelerator: electronAccelerator(item.accelerator, os) }
				: {}),
			...(id === undefined
				? {}
				: {
						click: (menuItem, window) => {
							// Menus are declarative: `checked` changes when the menu is set again.
							if (checkable) menuItem.checked = checked;
							onClick(id, (window as BrowserWindow | undefined) ?? undefined);
						},
					}),
			...(submenu ? { submenu: toElectron(submenu, os, onClick) } : {}),
		};
	});
}

type Route = (payload: unknown, event: IpcMainEvent) => void;

/** Runs menus on Electron. Pass the `electron` module. */
export function electronHost(
	electron: ElectronLike,
	options: { os?: SupportedOS } = {},
): MenuHost<BrowserWindow, ElectronAttachTarget> {
	const { app, Menu, BrowserWindow, ipcMain, dialog } = electron;
	// One IPC listener per message, routed by sender, however many views attach.
	const routes = new Map<
		string,
		{
			dispatch: (event: IpcMainEvent, ...args: unknown[]) => void;
			views: Map<number, Set<Route>>;
		}
	>();

	const listen = (message: string, contents: WebContents, route: Route) => {
		let entry = routes.get(message);
		if (!entry) {
			const views = new Map<number, Set<Route>>();
			const dispatch = (event: IpcMainEvent, payload?: unknown) => {
				for (const fn of views.get(event.sender.id) ?? []) fn(payload, event);
			};
			ipcMain.on(message, dispatch);
			entry = { dispatch, views };
			routes.set(message, entry);
		}
		const set = entry.views.get(contents.id) ?? new Set();
		set.add(route);
		entry.views.set(contents.id, set);
		return () => {
			set.delete(route);
			if (!set.size) entry.views.delete(contents.id);
		};
	};

	return {
		os: options.os,
		nativeRoles: (os) => (os === "macos" ? macRoles : otherRoles),
		setNativeMenu(items, { os, onClick }) {
			Menu.setApplicationMenu(
				items.length
					? Menu.buildFromTemplate(toElectron(items, os, onClick))
					: null,
			);
		},
		focusedWindow: () => BrowserWindow.getFocusedWindow() ?? undefined,
		controls: (window) => ({
			close: () => window.close(),
			hide: () => window.hide(),
			minimize: () => window.minimize(),
			maximize: () => window.maximize(),
			unmaximize: () => window.unmaximize(),
			isMaximized: () => window.isMaximized(),
			setFullScreen: (value) => window.setFullScreen(value),
			isFullScreen: () => window.isFullScreen(),
			reload: (ignoreCache) =>
				ignoreCache
					? window.webContents?.reloadIgnoringCache()
					: window.webContents?.reload(),
			toggleDevTools: () => window.webContents?.toggleDevTools(),
			getZoomLevel: () => window.webContents?.getZoomLevel() ?? 0,
			setZoomLevel: (level) => window.webContents?.setZoomLevel(level),
		}),
		quit: () => app.quit(),
		showAbout({ title, message, detail }) {
			dialog
				.showMessageBox({
					type: "info",
					title,
					message,
					detail,
					buttons: ["OK"],
				})
				.catch(() => {});
		},
		connect(target): MenuConnection<BrowserWindow> | undefined {
			const contents = "webContents" in target ? target.webContents : target;
			if (typeof contents?.send !== "function") return undefined;
			return {
				key: contents,
				send(message, payload) {
					if (!contents.isDestroyed()) contents.send(message, payload);
				},
				on: (message, listener) =>
					listen(message, contents, (payload, event) =>
						listener(
							payload,
							BrowserWindow.fromWebContents(event.sender) ?? undefined,
						),
					),
				onClose(listener) {
					contents.once("destroyed", listener);
					return () => contents.removeListener("destroyed", listener);
				},
			};
		},
		dispose() {
			for (const [message, { dispatch }] of routes)
				ipcMain.removeListener(message, dispatch);
			routes.clear();
		},
	};
}

/**
 * Creates a menu on Electron, shown natively and in every attached
 * `<electromenu-bar>` according to each OS's mode. Call it once the app is
 * ready, and import `electromenu/electron/preload` in your preload script.
 *
 * ```ts
 * import * as electron from "electron";
 * const menu = createMenu(electron, standardMenu({ appName: "Notes" }));
 * menu.attach(mainWindow);
 * ```
 */
export function createMenu(
	electron: ElectronLike,
	items: MenuItems<BrowserWindow>,
	options?: CreateMenuOptions<BrowserWindow>,
): Electromenu<BrowserWindow, ElectronAttachTarget> {
	return createHostMenu(electronHost(electron), items, options);
}
