import {
	MENU_READY_MESSAGE,
	MENU_SELECT_MESSAGE,
	MENU_STATE_MESSAGE,
} from "../shared/protocol.ts";
import type { MenuItem } from "../shared/types.ts";
import { createChannelPair } from "../test-utils.ts";
import {
	createMenu,
	type ElectrobunLike,
	type ElectrobunMenuItem,
	type ElectrobunWindowLike,
} from "./main.ts";
import type { UntypedRPC } from "./rpc.ts";
import { electrobunChannel } from "./webview.ts";

vi.mock("../core/os.ts", () => ({ currentOS: () => "win" }));

/** An Electrobun RPC instance backed by one end of a channel pair. */
function createRPC(): [UntypedRPC, UntypedRPC] {
	const [main, view] = createChannelPair();
	const wrap = (end: typeof main): UntypedRPC => {
		const off = new Map<unknown, () => void>();
		return {
			send: (message, payload) => end.send(message, payload),
			addMessageListener: (message, listener) =>
				off.set(listener, end.on(message, listener)),
			removeMessageListener: (_message, listener) => off.get(listener)?.(),
		};
	};
	return [wrap(main), wrap(view)];
}

function createWindow(id: number) {
	let zoom = 1;
	const scripts: string[] = [];
	const window = {
		id,
		close: vi.fn(),
		hide: vi.fn(),
		minimize: vi.fn(),
		maximize: vi.fn(),
		unmaximize: vi.fn(),
		isMaximized: () => false,
		setFullScreen: vi.fn(),
		isFullScreen: () => false,
		getPageZoom: () => zoom,
		setPageZoom: (value: number) => {
			zoom = value;
		},
		webview: {
			rpc: undefined as UntypedRPC | undefined,
			toggleDevTools: vi.fn(),
			executeJavascript: (js: string) => {
				scripts.push(js);
			},
		},
	} satisfies ElectrobunWindowLike & { webview: { rpc?: object } };
	return { window, scripts, zoom: () => zoom };
}

function createFakeElectrobun() {
	const menus: ElectrobunMenuItem[][] = [];
	const clickHandlers: ((event: unknown) => void)[] = [];
	const windows = new Map<number, ElectrobunWindowLike>();
	const events = new Map<string, Set<(event: unknown) => void>>();
	const messageBoxes: unknown[] = [];
	let quits = 0;
	const electrobun: ElectrobunLike = {
		ApplicationMenu: {
			setApplicationMenu: (menu) => {
				menus.push(menu);
			},
			on: (_name, handler) => {
				clickHandlers.push(handler);
			},
		},
		BrowserWindow: { getById: (id) => windows.get(id) },
		Utils: {
			quit: () => {
				quits++;
			},
			showMessageBox: (options) => {
				messageBoxes.push(options);
				return Promise.resolve();
			},
		},
		events: {
			on: (name, handler) => {
				const set = events.get(name) ?? new Set();
				set.add(handler);
				events.set(name, set);
			},
			off: (name, handler) => {
				events.get(name)?.delete(handler);
			},
		},
	};
	return {
		electrobun,
		menus,
		windows,
		messageBoxes,
		get quits() {
			return quits;
		},
		/** Emits Electrobun's global window `focus` or `blur` event. */
		windowEvent(name: "focus" | "blur", id: number) {
			for (const handler of events.get(name) ?? []) {
				handler({ name, data: { id } });
			}
		},
		clickNative(action: string) {
			for (const handler of clickHandlers) {
				handler({ name: "application-menu-clicked", data: { id: 0, action } });
			}
		},
	};
}

const options = { macos: { mode: "native" }, win: { mode: "native" } } as const;

describe("electrobun createMenu", () => {
	it("converts items to Electrobun's menu config", () => {
		const fake = createFakeElectrobun();
		createMenu(
			fake.electrobun,
			[
				{
					label: "&File",
					role: "help",
					submenu: [
						{ label: "Save", action: "save", accelerator: "CmdOrCtrl+S" },
						{ type: "separator" },
						{ label: "Wrap", action: "wrap", checked: true, visible: false },
						{ role: "copy", tooltip: "Copies" },
						{ role: "quit" },
					],
				},
			],
			options,
		);
		expect(fake.menus.at(-1)).toEqual([
			{
				label: "&File",
				enabled: true,
				checked: false,
				hidden: false,
				submenu: [
					{
						label: "Save",
						action: "electromenu:item:0",
						enabled: true,
						checked: false,
						hidden: false,
						accelerator: "CmdOrCtrl+S",
					},
					{ type: "divider" },
					{
						label: "Wrap",
						action: "electromenu:item:1",
						enabled: true,
						checked: true,
						hidden: true,
					},
					{
						label: "Copy",
						role: "copy",
						enabled: true,
						checked: false,
						hidden: false,
						tooltip: "Copies",
						accelerator: "CmdOrCtrl+C",
					},
					{
						label: "Quit",
						action: "electromenu:item:2",
						enabled: true,
						checked: false,
						hidden: false,
					},
				],
			},
		]);
	});

	it("routes native clicks to items, with the focused window", () => {
		const fake = createFakeElectrobun();
		const { window } = createWindow(4);
		fake.windows.set(4, window);
		const items: MenuItem[] = [
			{ label: "File", submenu: [{ label: "Save", action: "save" }] },
		];
		const menu = createMenu(fake.electrobun, items, options);
		const handler = vi.fn();
		menu.on("click", handler);

		fake.windowEvent("focus", 4);
		fake.clickNative("electromenu:item:0");
		fake.clickNative("someone-elses-action");
		expect(handler).toHaveBeenCalledTimes(1);
		expect(handler).toHaveBeenCalledWith(
			expect.objectContaining({ action: "save", window, source: "native" }),
		);

		fake.windowEvent("blur", 4);
		fake.clickNative("electromenu:item:0");
		expect(handler).toHaveBeenLastCalledWith(
			expect.objectContaining({ window: undefined }),
		);

		menu.dispose();
		fake.clickNative("electromenu:item:0");
		expect(handler).toHaveBeenCalledTimes(2);
	});

	it("attaches to windows, views and RPC instances, finding the clicked window", () => {
		const fake = createFakeElectrobun();
		const first = createWindow(1).window;
		const second = createWindow(2).window;
		fake.windows.set(1, first);
		fake.windows.set(2, second);
		const menu = createMenu(fake.electrobun, [{ label: "Go", action: "go" }], {
			win: { mode: "webview" },
		});
		const handler = vi.fn();
		menu.on("click", handler);

		const [main, view] = createRPC();
		first.webview.rpc = main;
		menu.attach(first);
		menu.attach(main);
		view.send(MENU_SELECT_MESSAGE, { version: 0, path: [0] });
		expect(handler).toHaveBeenCalledTimes(1);
		expect(handler.mock.lastCall?.[0].window).toBe(first);
		menu.detach(main);

		const [viewMain, viewSide] = createRPC();
		menu.attach({ rpc: viewMain, windowId: 2 });
		viewSide.send(MENU_SELECT_MESSAGE, { version: 0, path: [0] });
		expect(handler.mock.lastCall?.[0].window).toBe(second);

		// Attached by RPC alone, the webview's channel says which window it's in.
		const [rpcMain, rpcView] = createRPC();
		menu.attach(rpcMain);
		const states = vi.fn();
		rpcView.addMessageListener(MENU_STATE_MESSAGE, states);
		vi.stubGlobal("__electrobunWindowId", 2);
		const channel = electrobunChannel(rpcView);
		channel.send(MENU_READY_MESSAGE, {});
		expect(states).toHaveBeenCalledTimes(1);
		channel.send(MENU_SELECT_MESSAGE, { version: 0, path: [0] });
		expect(handler.mock.lastCall?.[0].window).toBe(second);
		vi.unstubAllGlobals();

		expect(() => menu.attach({} as never)).toThrow(TypeError);
	});

	it("performs view roles and About with Electrobun's APIs", () => {
		const fake = createFakeElectrobun();
		const { window, scripts, zoom } = createWindow(1);
		fake.windows.set(1, window);
		createMenu(
			fake.electrobun,
			[
				{
					label: "View",
					submenu: [
						{ role: "zoomIn" },
						{ role: "reload" },
						{ role: "toggleDevTools" },
						{ role: "about", label: "About Notes", data: { version: "2.0" } },
						{ role: "quit" },
					],
				},
			],
			options,
		);
		fake.windowEvent("focus", 1);
		for (let id = 0; id < 5; id++) fake.clickNative(`electromenu:item:${id}`);
		expect(zoom()).toBeCloseTo(Math.sqrt(1.2));
		expect(scripts).toEqual(["location.reload()"]);
		expect(window.webview.toggleDevTools).toHaveBeenCalled();
		expect(fake.messageBoxes).toEqual([
			{
				type: "info",
				title: "About Notes",
				message: "About Notes",
				detail: "Version 2.0",
				buttons: ["OK"],
			},
		]);
		expect(fake.quits).toBe(1);
	});
});
