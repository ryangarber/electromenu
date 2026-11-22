import type {
	AboutOptions,
	MenuHost,
	MenuWindowControls,
} from "./core/host.ts";
import type { NativeMenuItem } from "./core/native.ts";
import type { MenuChannel } from "./shared/protocol.ts";
import type { SupportedOS } from "./shared/types.ts";

type Listener = (payload: unknown) => void;

export type FakeEndpoint = MenuChannel & {
	sent: { message: string; payload: unknown }[];
};

/** Two connected channel ends that deliver JSON copies synchronously, like IPC. */
export function createChannelPair(): [FakeEndpoint, FakeEndpoint] {
	const create = () => {
		const listeners = new Map<string, Set<Listener>>();
		const endpoint = {
			sent: [] as { message: string; payload: unknown }[],
			peer: undefined as
				| undefined
				| { deliver: (message: string, payload: unknown) => void },
			deliver(message: string, payload: unknown) {
				for (const listener of listeners.get(message) ?? []) {
					listener(JSON.parse(JSON.stringify(payload ?? null)));
				}
			},
			send(message: string, payload: unknown) {
				endpoint.sent.push({ message, payload });
				endpoint.peer?.deliver(message, payload);
			},
			on(message: string, listener: Listener) {
				const set = listeners.get(message) ?? new Set();
				set.add(listener);
				listeners.set(message, set);
				return () => {
					set.delete(listener);
				};
			},
		};
		return endpoint;
	};
	const main = create();
	const view = create();
	main.peer = view;
	view.peer = main;
	return [main, view];
}

export function createFakeWindow(id = 1) {
	const state = {
		maximized: false,
		fullScreen: false,
		closed: false,
		minimized: false,
		zoomLevel: 0,
		reloads: [] as boolean[],
		devTools: 0,
	};
	const controls: Required<MenuWindowControls> = {
		close: () => {
			state.closed = true;
		},
		hide: () => {},
		minimize: () => {
			state.minimized = true;
		},
		maximize: () => {
			state.maximized = true;
		},
		unmaximize: () => {
			state.maximized = false;
		},
		isMaximized: () => state.maximized,
		setFullScreen: (value) => {
			state.fullScreen = value;
		},
		isFullScreen: () => state.fullScreen,
		reload: (ignoreCache) => {
			state.reloads.push(ignoreCache);
		},
		toggleDevTools: () => {
			state.devTools++;
		},
		getZoomLevel: () => state.zoomLevel,
		setZoomLevel: (level) => {
			state.zoomLevel = level;
		},
	};
	return { id, controls, state };
}

export type FakeWindow = ReturnType<typeof createFakeWindow>;

/** A webview as the fake host sees it: the main end of a channel, in a window. */
export type FakeView = {
	endpoint: FakeEndpoint;
	window?: FakeWindow;
	closers: Set<() => void>;
	close(): void;
};

/** Returns the view to attach and the end its `<electromenu-bar>` uses. */
export function createFakeView(window?: FakeWindow): [FakeView, FakeEndpoint] {
	const [main, view] = createChannelPair();
	const closers = new Set<() => void>();
	const fake: FakeView = {
		endpoint: main,
		window,
		closers,
		close: () => {
			for (const listener of [...closers]) listener();
		},
	};
	return [fake, view];
}

const editRoles = ["undo", "redo", "cut", "copy", "paste", "selectAll"];

const fakeMacRoles = new Set([
	...editRoles,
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
]);

const fakeOtherRoles = new Set(editRoles);

/** A host that records what the menu asks of the runtime. */
export function createFakeHost(os: SupportedOS = "win") {
	const nativeMenus: NativeMenuItem[][] = [];
	const abouts: AboutOptions[] = [];
	let onClick: ((id: number, window?: FakeWindow) => void) | undefined;
	let quits = 0;
	let disposed = false;
	const state = { focused: undefined as FakeWindow | undefined };
	const host = {
		os,
		nativeRoles: (os) => (os === "macos" ? fakeMacRoles : fakeOtherRoles),
		setNativeMenu(items, context) {
			nativeMenus.push(items);
			onClick = context.onClick;
		},
		focusedWindow: () => state.focused,
		controls: (window) => window.controls,
		quit: () => {
			quits++;
		},
		showAbout: (options) => {
			abouts.push(options);
		},
		connect: (view) => ({
			key: view.endpoint,
			send: (message, payload) => view.endpoint.send(message, payload),
			on: (message, listener) =>
				view.endpoint.on(message, (payload) => listener(payload, view.window)),
			onClose: (listener) => {
				view.closers.add(listener);
				return () => view.closers.delete(listener);
			},
		}),
		dispose: () => {
			disposed = true;
		},
	} satisfies MenuHost<FakeWindow, FakeView>;
	return {
		host,
		nativeMenus,
		abouts,
		get focused() {
			return state.focused;
		},
		set focused(window: FakeWindow | undefined) {
			state.focused = window;
		},
		get quits() {
			return quits;
		},
		get disposed() {
			return disposed;
		},
		/** Clicks the native item labeled `label`, searching every submenu. */
		clickNative(label: string, window?: FakeWindow) {
			const find = (items: NativeMenuItem[]): NativeMenuItem | undefined => {
				for (const item of items) {
					if (item.type === "separator") continue;
					if (item.label === label && !item.submenu) return item;
					const found = item.submenu && find(item.submenu);
					if (found) return found;
				}
				return undefined;
			};
			const item = find(nativeMenus.at(-1) ?? []);
			if (item?.type !== "normal" || item.id === undefined)
				throw new Error(`no clickable native item "${label}"`);
			onClick?.(item.id, window);
		},
	};
}

export const allWebview = {
	macos: { mode: "webview" },
	win: { mode: "webview" },
	linux: { mode: "webview" },
} as const;

export const allNative = {
	macos: { mode: "native" },
	win: { mode: "native" },
	linux: { mode: "native" },
} as const;
