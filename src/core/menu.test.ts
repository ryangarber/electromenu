import {
	MENU_READY_MESSAGE,
	MENU_SELECT_MESSAGE,
	MENU_STATE_MESSAGE,
	type MenuStatePayload,
} from "../shared/protocol.ts";
import type { MenuItem } from "../shared/types.ts";
import {
	allNative,
	allWebview,
	createFakeHost,
	createFakeView,
	createFakeWindow,
} from "../test-utils.ts";
import { createMenu } from "./menu.ts";
import { standardMenu } from "./preset.ts";

const payload = { nested: { value: 1 } };

const items: MenuItem[] = [
	{
		label: "&File",
		submenu: [
			{
				label: "Save",
				action: "save",
				accelerator: "CmdOrCtrl+S",
				data: payload,
			},
			{ type: "separator" },
			{ role: "quit" },
		],
	},
	{
		label: "View",
		submenu: [
			{ role: "toggleFullScreen" },
			{ label: "Disabled", action: "nope", enabled: false },
		],
	},
];

const stateOf = (sent: { payload: unknown }[]) =>
	sent.at(-1)?.payload as MenuStatePayload;

describe("createMenu", () => {
	it("installs the native menu in native mode and reports native clicks", () => {
		const fake = createFakeHost();
		const window = createFakeWindow();
		fake.focused = window;
		const menu = createMenu(fake.host, items, allNative);
		expect(menu.mode).toBe("native");
		expect(fake.nativeMenus.at(-1)?.[0]).toEqual({
			type: "normal",
			label: "&File",
			enabled: true,
			visible: true,
			submenu: [
				{
					type: "normal",
					label: "Save",
					enabled: true,
					visible: true,
					id: 0,
					accelerator: "CmdOrCtrl+S",
				},
				{ type: "separator" },
				// Windows performs `quit` through the host, not natively.
				{
					type: "normal",
					label: "Quit",
					enabled: true,
					visible: true,
					id: 1,
				},
			],
		});

		const handler = vi.fn();
		menu.on("click", handler);
		fake.clickNative("Save");
		expect(handler).toHaveBeenCalledWith({
			item: (items[0] as { submenu: MenuItem[] }).submenu[0],
			action: "save",
			data: payload,
			window,
			source: "native",
		});
		fake.clickNative("Quit");
		expect(fake.quits).toBe(1);
	});

	it("calls an item's click before the menu's listeners", () => {
		const fake = createFakeHost();
		const calls: string[] = [];
		const menu = createMenu(
			fake.host,
			[
				{
					label: "Go",
					action: "go",
					click: (event) => calls.push(`click ${event.action}`),
				},
			],
			allNative,
		);
		menu.on("click", () => calls.push("listener"));
		fake.clickNative("Go");
		expect(calls).toEqual(["click go", "listener"]);
	});

	it("clears the native menu on Windows and syncs serialized items to attached views in webview mode", () => {
		const fake = createFakeHost();
		const menu = createMenu(fake.host, items, allWebview);
		expect(fake.nativeMenus.at(-1)).toEqual([]);

		const [view] = createFakeView();
		menu.attach(view);
		expect(view.endpoint.sent.at(-1)?.message).toBe(MENU_STATE_MESSAGE);
		const state = stateOf(view.endpoint.sent);
		expect(state.mode).toBe("webview");
		expect(state.items[0]).toMatchObject({ type: "normal", label: "&File" });
		expect(state.items[0]).not.toHaveProperty("data");
		const file = state.items[0];
		expect(file?.type === "normal" && file.submenu?.[2]).toMatchObject({
			label: "Quit",
			role: "quit",
		});
	});

	it("resends state when a view reports ready and when the menu changes", () => {
		const fake = createFakeHost();
		const menu = createMenu(fake.host, items, allWebview);
		const [view, bar] = createFakeView();
		const states: MenuStatePayload[] = [];
		bar.on(MENU_STATE_MESSAGE, (state) =>
			states.push(state as MenuStatePayload),
		);
		menu.attach(view);
		menu.attach(view);

		bar.send(MENU_READY_MESSAGE, {});
		menu.setApplicationMenu([{ label: "Only", action: "only" }]);
		expect(states).toHaveLength(3);
		expect(states[2]).toMatchObject({ version: 1, items: [{ label: "Only" }] });
	});

	it("reports clicks from webviews with the original data and window, ignoring stale and disabled items", () => {
		const fake = createFakeHost();
		const menu = createMenu(fake.host, items, allWebview);
		const window = createFakeWindow(7);
		const [view, bar] = createFakeView(window);
		menu.attach(view);
		const handler = vi.fn();
		menu.on("click", handler);

		bar.send(MENU_SELECT_MESSAGE, { version: 0, path: [0, 0] });
		expect(handler).toHaveBeenCalledTimes(1);
		const event = handler.mock.calls[0]?.[0];
		expect(event).toMatchObject({
			action: "save",
			source: "webview",
			window,
		});
		expect(event.data).toBe(payload);

		bar.send(MENU_SELECT_MESSAGE, { version: 0, path: [1, 1] });
		bar.send(MENU_SELECT_MESSAGE, { version: 0, path: [0, 1] });
		bar.send(MENU_SELECT_MESSAGE, { version: 0, path: [0] });
		bar.send(MENU_SELECT_MESSAGE, { version: 5, path: [0, 0] });
		bar.send(MENU_SELECT_MESSAGE, { path: "nope" });
		expect(handler).toHaveBeenCalledTimes(1);
	});

	it("performs window, view and app roles through the host", () => {
		const fake = createFakeHost();
		const window = createFakeWindow(3);
		const menu = createMenu(
			fake.host,
			[
				...items,
				{
					label: "Page",
					submenu: [
						{ role: "zoomIn" },
						{ role: "zoomOut" },
						{ role: "resetZoom" },
						{ role: "reload" },
						{ role: "forceReload" },
						{ role: "toggleDevTools" },
						// Electron's spelling.
						{ role: "togglefullscreen" },
					],
				},
			],
			allWebview,
		);
		const [view, bar] = createFakeView(window);
		menu.attach(view);
		const select = (...path: number[]) =>
			bar.send(MENU_SELECT_MESSAGE, { version: 0, path });

		select(1, 0);
		expect(window.state.fullScreen).toBe(true);
		select(2, 6);
		expect(window.state.fullScreen).toBe(false);
		select(2, 0);
		select(2, 0);
		select(2, 1);
		expect(window.state.zoomLevel).toBe(0.5);
		select(2, 2);
		expect(window.state.zoomLevel).toBe(0);
		select(2, 3);
		select(2, 4);
		expect(window.state.reloads).toEqual([false, true]);
		select(2, 5);
		expect(window.state.devTools).toBe(1);
		select(0, 2);
		expect(fake.quits).toBe(1);
	});

	it("lets role handlers override or fall through to built-ins", () => {
		const fake = createFakeHost();
		const about = vi.fn();
		const quit = vi.fn(() => false);
		const window = createFakeWindow();
		const menu = createMenu(
			fake.host,
			[{ label: "App", submenu: [{ role: "about" }, { role: "quit" }] }],
			{ ...allWebview, roles: { about, quit } },
		);
		const [view, bar] = createFakeView(window);
		menu.attach(view);

		bar.send(MENU_SELECT_MESSAGE, { version: 0, path: [0, 0] });
		bar.send(MENU_SELECT_MESSAGE, { version: 0, path: [0, 1] });
		expect(about).toHaveBeenCalledWith(
			expect.objectContaining({ role: "about", window, source: "webview" }),
		);
		expect(quit).toHaveBeenCalled();
		expect(fake.quits).toBe(1);
		expect(fake.abouts).toEqual([]);
	});

	it("keeps a native menu on macOS in webview mode, laid out for the Mac", () => {
		const fake = createFakeHost("macos");
		createMenu(fake.host, items, allWebview);
		const native = fake.nativeMenus.at(-1) ?? [];
		expect(native.map((item) => item.type === "normal" && item.label)).toEqual([
			"App",
			"Edit",
			"Window",
		]);
		expect(native[0]).toMatchObject({
			role: "appMenu",
			submenu: expect.arrayContaining([
				expect.objectContaining({ role: "quit", accelerator: "CmdOrCtrl+Q" }),
			]),
		});
		expect(native[2]).toMatchObject({ role: "windowMenu" });
	});

	it("places items per OS and leaves shortcuts of native items to the native menu", () => {
		const fake = createFakeHost("macos");
		const placed: MenuItem[] = [
			{
				label: "&File",
				submenu: [
					{
						label: "&New",
						action: "new",
						accelerator: "CmdOrCtrl+N",
						macos: { mode: "both" },
					},
					{
						label: "Native only",
						action: "native-only",
						macos: { mode: "native" },
						win: { mode: "none" },
					},
					{ label: "Webview only", action: "webview-only", data: payload },
					// Its default shortcut belongs to the native menu too.
					{ role: "close", macos: { mode: "both" } },
				],
			},
		];
		const menu = createMenu(fake.host, placed, allWebview);
		const nativeFile = fake.nativeMenus
			.at(-1)
			?.find((item) => item.type === "normal" && item.label === "File");
		expect(nativeFile).toMatchObject({
			submenu: [
				{ label: "New", id: 0, accelerator: "CmdOrCtrl+N" },
				{ label: "Native only", id: 1 },
				{ label: "Close", role: "close", accelerator: "CmdOrCtrl+W" },
			],
		});

		const [view, bar] = createFakeView();
		menu.attach(view);
		const file = stateOf(view.endpoint.sent).items[0];
		expect(file?.type === "normal" && file.submenu).toMatchObject([
			{ label: "&New", nativeAccelerator: true },
			{ label: "Webview only" },
			{ role: "close", accelerator: "CmdOrCtrl+W", nativeAccelerator: true },
		]);
		expect(file?.type === "normal" && file.submenu?.[1]).not.toHaveProperty(
			"nativeAccelerator",
		);

		// Webview paths index into the webview's items, not the original menu.
		const handler = vi.fn();
		menu.on("click", handler);
		bar.send(MENU_SELECT_MESSAGE, { version: 0, path: [0, 1] });
		expect(handler.mock.calls[0]?.[0]).toMatchObject({
			action: "webview-only",
			data: payload,
		});
	});

	it("runs role handlers for native clicks, with the focused window", () => {
		const fake = createFakeHost("macos");
		const window = createFakeWindow(4);
		const close = vi.fn();
		createMenu(
			fake.host,
			[{ label: "File", submenu: [{ role: "close" }, { role: "quit" }] }],
			{ ...allNative, roles: { close } },
		);
		const file = fake.nativeMenus
			.at(-1)
			?.find((item) => item.type === "normal" && item.label === "File");
		// Handled roles become plain items; the others stay native.
		expect(file).toMatchObject({
			submenu: [{ label: "Close", id: 0, accelerator: "CmdOrCtrl+W" }],
		});
		expect(
			file?.type === "normal" && file.submenu?.[0] && "role" in file.submenu[0],
		).toBe(false);

		fake.focused = window;
		fake.clickNative("Close");
		expect(close).toHaveBeenCalledWith(
			expect.objectContaining({ role: "close", window, source: "native" }),
		);
		fake.focused = undefined;
		fake.clickNative("Close");
		expect(close).toHaveBeenLastCalledWith(
			expect.objectContaining({ window: undefined }),
		);
	});

	it("builds templates for the current OS and mode", () => {
		const fake = createFakeHost("macos");
		const menu = createMenu(
			fake.host,
			standardMenu({ appName: "Notes" }),
			allWebview,
		);
		expect(menu.items[0]).toMatchObject({
			label: "Notes",
			role: "appMenu",
			macos: { mode: "both" },
		});
		expect(fake.nativeMenus.at(-1)?.[0]).toMatchObject({
			label: "Notes",
			role: "appMenu",
		});

		menu.setApplicationMenu(standardMenu());
		// The OS is resolved once, when the menu is created.
		expect(menu.items[0]).toMatchObject({ label: "App", role: "appMenu" });
	});

	it("shows the built-in About dialog for about items", () => {
		const fake = createFakeHost();
		const menu = createMenu(
			fake.host,
			standardMenu({ appName: "Notes", version: "1.2.0" }),
			allWebview,
		);
		const [view, bar] = createFakeView();
		menu.attach(view);
		const help = stateOf(view.endpoint.sent).items.findIndex(
			(item) => item.type === "normal" && item.label === "&Help",
		);
		bar.send(MENU_SELECT_MESSAGE, { version: 0, path: [help, 0] });
		expect(fake.abouts).toEqual([
			{ title: "About Notes", message: "Notes", detail: "Version 1.2.0" },
		]);
	});

	it("stops listening after detach, close and dispose", () => {
		const fake = createFakeHost();
		const menu = createMenu(fake.host, items, allWebview);
		const [view, bar] = createFakeView();
		const detach = menu.attach(view);
		const handler = vi.fn();
		menu.on("click", handler);

		detach();
		bar.send(MENU_SELECT_MESSAGE, { version: 0, path: [0, 0] });
		menu.attach(view);
		view.close();
		bar.send(MENU_SELECT_MESSAGE, { version: 0, path: [0, 0] });
		expect(view.closers.size).toBe(0);
		menu.attach(view);
		menu.dispose();
		bar.send(MENU_SELECT_MESSAGE, { version: 0, path: [0, 0] });
		expect(handler).not.toHaveBeenCalled();
		expect(fake.disposed).toBe(true);
	});
});
