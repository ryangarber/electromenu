import type {
	BrowserWindow,
	MenuItem as ElectronMenuItem,
	IpcMainEvent,
	Menu,
	MenuItemConstructorOptions,
} from "electron";
import {
	MENU_READY_MESSAGE,
	MENU_SELECT_MESSAGE,
	MENU_STATE_MESSAGE,
} from "../shared/protocol.ts";
import type { SupportedOS } from "../shared/types.ts";
import { createMenu, type ElectronLike, electronAccelerator } from "./main.ts";

const platform = vi.hoisted(() => ({ os: "win" as SupportedOS }));
vi.mock("../core/os.ts", () => ({ currentOS: () => platform.os }));

beforeEach(() => {
	platform.os = "win";
});

type Listener = (...args: unknown[]) => void;

function createFakeWindow(id: number) {
	const listeners = new Map<string, Set<Listener>>();
	let zoomLevel = 0;
	const webContents = {
		id,
		destroyed: false,
		sent: [] as { channel: string; payload: unknown }[],
		send(channel: string, payload: unknown) {
			webContents.sent.push({ channel, payload });
		},
		isDestroyed: () => webContents.destroyed,
		once(event: string, listener: Listener) {
			const set = listeners.get(event) ?? new Set();
			set.add(listener);
			listeners.set(event, set);
		},
		removeListener(event: string, listener: Listener) {
			listeners.get(event)?.delete(listener);
		},
		destroy() {
			webContents.destroyed = true;
			for (const listener of listeners.get("destroyed") ?? []) listener();
		},
		reload: vi.fn(),
		reloadIgnoringCache: vi.fn(),
		toggleDevTools: vi.fn(),
		getZoomLevel: () => zoomLevel,
		setZoomLevel: (level: number) => {
			zoomLevel = level;
		},
	};
	const window = {
		id,
		webContents,
		close: vi.fn(),
		hide: vi.fn(),
		minimize: vi.fn(),
		maximize: vi.fn(),
		unmaximize: vi.fn(),
		isMaximized: () => false,
		setFullScreen: vi.fn(),
		isFullScreen: () => false,
	};
	return {
		window: window as unknown as BrowserWindow,
		contents: webContents,
		zoomLevel: () => zoomLevel,
	};
}

function createFakeElectron() {
	const menus: (MenuItemConstructorOptions[] | null)[] = [];
	const ipc = new Map<string, Set<Listener>>();
	const windows: BrowserWindow[] = [];
	const messageBoxes: unknown[] = [];
	let focused: BrowserWindow | undefined;
	let quits = 0;
	const electron: ElectronLike = {
		app: {
			quit: () => {
				quits++;
			},
		},
		Menu: {
			buildFromTemplate: (template) => ({ template }) as unknown as Menu,
			setApplicationMenu: (menu) => {
				menus.push(
					menu
						? (menu as unknown as { template: MenuItemConstructorOptions[] })
								.template
						: null,
				);
			},
		},
		BrowserWindow: {
			getFocusedWindow: () => focused ?? null,
			fromWebContents: (contents) =>
				windows.find((window) => window.webContents === contents) ?? null,
		},
		ipcMain: {
			on: (channel, listener) => {
				const set = ipc.get(channel) ?? new Set();
				set.add(listener as Listener);
				ipc.set(channel, set);
			},
			removeListener: (channel, listener) => {
				ipc.get(channel)?.delete(listener as Listener);
			},
		},
		dialog: {
			showMessageBox: (options) => {
				messageBoxes.push(options);
				return Promise.resolve();
			},
		},
	};
	return {
		electron,
		menus,
		windows,
		messageBoxes,
		ipc,
		get quits() {
			return quits;
		},
		focus(window: BrowserWindow | undefined) {
			focused = window;
		},
		/** Sends an IPC message from a renderer, as `ipcRenderer.send` would. */
		fromRenderer(sender: { id: number }, channel: string, payload: unknown) {
			const event = { sender } as unknown as IpcMainEvent;
			for (const listener of ipc.get(channel) ?? []) listener(event, payload);
		},
		/** Clicks the native item labeled `label`, as Electron would. */
		clickNative(label: string, window?: BrowserWindow) {
			const find = (
				items: MenuItemConstructorOptions[],
			): MenuItemConstructorOptions | undefined => {
				for (const item of items) {
					if (item.label === label) return item;
					const found = Array.isArray(item.submenu) && find(item.submenu);
					if (found) return found;
				}
				return undefined;
			};
			const item = find(menus.at(-1) ?? []);
			const menuItem = { checked: !item?.checked } as ElectronMenuItem;
			item?.click?.(menuItem, window, {} as never);
			return menuItem;
		},
	};
}

const native = { macos: { mode: "native" }, win: { mode: "native" } } as const;

describe("electron createMenu", () => {
	it("converts items to Electron templates with Electron's role names", () => {
		platform.os = "macos";
		const fake = createFakeElectron();
		createMenu(
			fake.electron,
			[
				{ label: "File", submenu: [{ label: "Open", action: "open" }] },
				{
					label: "View",
					submenu: [
						{ role: "showAll" },
						{ role: "front" },
						{ role: "toggleFullScreen" },
						{ role: "enterFullScreen" },
						{ label: "Wrap", action: "wrap", checked: true, tooltip: "Tip" },
						{ label: "Find", action: "find", accelerator: "F" },
					],
				},
				{ label: "Window", submenu: [{ role: "minimize" }] },
			],
			native,
		);
		const template = fake.menus.at(-1) ?? [];
		expect(template.map((item) => [item.label, item.role])).toEqual([
			["App", "appMenu"],
			["File", undefined],
			["Edit", undefined],
			["View", undefined],
			["Window", "window"],
		]);
		const view = template[3];
		expect(view).toMatchObject({ label: "View", type: "submenu" });
		expect(view?.submenu).toEqual([
			expect.objectContaining({ role: "unhide", label: "Show All" }),
			expect.objectContaining({ role: "front" }),
			expect.objectContaining({
				role: "togglefullscreen",
				accelerator: "Ctrl+Cmd+F",
			}),
			// Electron has no enterFullScreen, so it's run by the menu.
			expect.objectContaining({ label: "Enter Full Screen", type: "normal" }),
			expect.objectContaining({
				type: "checkbox",
				checked: true,
				toolTip: "Tip",
			}),
			// A bare key gets Cmd on macOS, as in Electrobun and the webview.
			expect.objectContaining({ label: "Find", accelerator: "Cmd+F" }),
		]);
		expect(
			(view?.submenu as MenuItemConstructorOptions[] | undefined)?.[0],
		).not.toHaveProperty("click");
	});

	it("removes the menu in webview mode on Windows", () => {
		const fake = createFakeElectron();
		createMenu(fake.electron, [{ label: "Go", action: "go" }]);
		expect(fake.menus).toEqual([null]);
	});

	it("reports clicks with Electron's window, keeping check marks declarative", () => {
		const fake = createFakeElectron();
		const { window } = createFakeWindow(1);
		const menu = createMenu(
			fake.electron,
			[
				{
					label: "View",
					submenu: [
						{ label: "Wrap", action: "wrap", checked: false, data: 1 },
						{ role: "minimize" },
					],
				},
			],
			native,
		);
		const handler = vi.fn();
		menu.on("click", handler);
		const clicked = fake.clickNative("Wrap", window);
		expect(clicked.checked).toBe(false);
		expect(handler).toHaveBeenCalledWith(
			expect.objectContaining({
				action: "wrap",
				data: 1,
				window,
				source: "native",
			}),
		);
		fake.clickNative("Minimize", window);
		expect(window.minimize).toHaveBeenCalled();
	});

	it("routes IPC by sender with one listener per message, until a view is destroyed", () => {
		const fake = createFakeElectron();
		const first = createFakeWindow(1);
		const second = createFakeWindow(2);
		fake.windows.push(first.window, second.window);
		const menu = createMenu(fake.electron, [{ label: "Go", action: "go" }]);
		const handler = vi.fn();
		menu.on("click", handler);

		menu.attach(first.window);
		menu.attach(second.window.webContents);
		menu.attach({ webContents: second.window.webContents });
		expect(fake.ipc.get(MENU_SELECT_MESSAGE)?.size).toBe(1);
		expect(second.contents.sent).toHaveLength(1);
		expect(second.contents.sent[0]?.channel).toBe(MENU_STATE_MESSAGE);

		fake.fromRenderer(first.contents, MENU_READY_MESSAGE, {});
		expect(first.contents.sent).toHaveLength(2);
		expect(second.contents.sent).toHaveLength(1);

		fake.fromRenderer(second.contents, MENU_SELECT_MESSAGE, {
			version: 0,
			path: [0],
		});
		expect(handler.mock.lastCall?.[0]).toMatchObject({
			window: second.window,
			source: "webview",
		});

		second.contents.destroy();
		fake.fromRenderer(second.contents, MENU_SELECT_MESSAGE, {
			version: 0,
			path: [0],
		});
		menu.setApplicationMenu([{ label: "Again", action: "again" }]);
		expect(handler).toHaveBeenCalledTimes(1);
		expect(first.contents.sent).toHaveLength(3);
		expect(second.contents.sent).toHaveLength(1);

		menu.dispose();
		expect(fake.ipc.get(MENU_SELECT_MESSAGE)?.size).toBe(0);
	});

	it("performs view roles and About with Electron's APIs", () => {
		const fake = createFakeElectron();
		const { window, contents, zoomLevel } = createFakeWindow(1);
		fake.focus(window);
		createMenu(
			fake.electron,
			[
				{
					label: "View",
					submenu: [
						{ role: "zoomOut" },
						{ role: "forceReload" },
						{ role: "toggleDevTools" },
						{ role: "about", label: "&About", data: { name: "Notes" } },
						{ role: "quit", label: "E&xit" },
					],
				},
			],
			native,
		);
		for (const label of ["Zoom Out", "Force Reload", "Toggle Developer Tools"])
			fake.clickNative(label);
		fake.clickNative("&About");
		fake.clickNative("E&xit");
		expect(zoomLevel()).toBe(-0.5);
		expect(contents.reloadIgnoringCache).toHaveBeenCalled();
		expect(contents.toggleDevTools).toHaveBeenCalled();
		expect(fake.messageBoxes).toEqual([
			{
				type: "info",
				title: "About",
				message: "Notes",
				detail: "",
				buttons: ["OK"],
			},
		]);
		expect(fake.quits).toBe(1);
	});
});

describe("electronAccelerator", () => {
	it("adds the modifiers Electrobun gives keys without any", () => {
		expect(electronAccelerator("N", "macos")).toBe("Cmd+N");
		expect(electronAccelerator("F5", "macos")).toBe("Cmd+F5");
		expect(electronAccelerator("N", "win")).toBe("Ctrl+N");
		expect(electronAccelerator("F11", "linux")).toBe("F11");
		expect(electronAccelerator("Alt+F4", "win")).toBe("Alt+F4");
	});
});
