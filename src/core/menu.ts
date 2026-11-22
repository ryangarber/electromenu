import { resolveMenuMode } from "../shared/mode.ts";
import { originOf, placeItems } from "../shared/placement.ts";
import {
	MENU_READY_MESSAGE,
	MENU_SELECT_MESSAGE,
	MENU_STATE_MESSAGE,
	type MenuSelectPayload,
	type MenuStatePayload,
} from "../shared/protocol.ts";
import {
	itemAction,
	itemAtPath,
	itemRole,
	roleLabel,
	serializeMenu,
	stripMnemonics,
} from "../shared/roles.ts";
import type {
	MenuClickEvent,
	MenuClickSource,
	MenuConfig,
	MenuItem,
	MenuMode,
	MenuRole,
	NormalMenuItem,
	SupportedOS,
} from "../shared/types.ts";
import type { MenuConnection, MenuHost, MenuWindowControls } from "./host.ts";
import { buildNativeMenu, type NativeMenu } from "./native.ts";
import { currentOS } from "./os.ts";

export type RoleHandlerContext<W = unknown> = {
	role: MenuRole;
	item: NormalMenuItem<W>;
	/** The window the item was clicked in, or the focused window for native clicks. */
	window?: W;
	source: MenuClickSource;
};

/** Return `false` to fall through to the built-in handler. */
export type RoleHandler<W = unknown> = (
	context: RoleHandlerContext<W>,
) => unknown;

export type CreateMenuOptions<W = unknown> = Partial<MenuConfig> & {
	/**
	 * Handlers for roles, from the webview menu and the native menu alike.
	 * Built-in handlers cover `about`, `quit`, `close`, `hide`, `minimize`,
	 * `zoom`, the full screen roles, `reload`, `forceReload`,
	 * `toggleDevTools` and the zoom roles; on macOS the native menu performs
	 * most roles itself unless they have a handler here.
	 */
	roles?: Partial<Record<MenuRole, RoleHandler<W>>>;
};

/** Builds items for the current OS and the menu's mode there, like `standardMenu()`. */
export type MenuTemplate<W = unknown> = (context: {
	os: SupportedOS;
	mode: MenuMode;
}) => MenuItem<W>[];

export type MenuItems<W = unknown> = MenuItem<W>[] | MenuTemplate<W>;

export type MenuClickHandler<W = unknown> = (event: MenuClickEvent<W>) => void;

export interface Electromenu<W = unknown, T = unknown> {
	readonly os: SupportedOS;
	/** The mode resolved for the current OS. */
	readonly mode: MenuMode;
	readonly items: readonly MenuItem<W>[];
	/** Replaces the menu, natively and in every attached webview. */
	setApplicationMenu(items: MenuItems<W>): void;
	/** Receives clicks from the native menu and from webview menus alike, after the item's `click`. */
	on(name: "click", handler: MenuClickHandler<W>): () => void;
	off(name: "click", handler: MenuClickHandler<W>): void;
	/** Syncs the menu with an `<electromenu-bar>` in this window or view. */
	attach(target: T): () => void;
	detach(target: T): void;
	dispose(): void;
}

type Builtin = (context: {
	item: NormalMenuItem;
	controls: MenuWindowControls | undefined;
	host: MenuHost<never, never>;
}) => void;

const zoomBy =
	(delta: number): Builtin =>
	({ controls }) =>
		controls?.setZoomLevel?.(
			delta === 0 ? 0 : (controls.getZoomLevel?.() ?? 0) + delta,
		);

const builtinRoles: Partial<Record<string, Builtin>> = {
	about: ({ item, host }) => {
		const title = stripMnemonics(item.label || roleLabel("about"));
		const info = aboutInfo(item.data);
		host.showAbout({
			title,
			message: info.name ?? title,
			detail: info.version ? `Version ${info.version}` : "",
		});
	},
	quit: ({ host }) => host.quit(),
	close: ({ controls }) => controls?.close(),
	hide: ({ controls }) => controls?.hide(),
	minimize: ({ controls }) => controls?.minimize(),
	zoom: ({ controls }) =>
		controls?.isMaximized() ? controls.unmaximize() : controls?.maximize(),
	toggleFullScreen: ({ controls }) =>
		controls?.setFullScreen(!controls.isFullScreen()),
	enterFullScreen: ({ controls }) => controls?.setFullScreen(true),
	exitFullScreen: ({ controls }) => controls?.setFullScreen(false),
	reload: ({ controls }) => controls?.reload?.(false),
	forceReload: ({ controls }) => controls?.reload?.(true),
	toggleDevTools: ({ controls }) => controls?.toggleDevTools?.(),
	resetZoom: zoomBy(0),
	zoomIn: zoomBy(0.5),
	zoomOut: zoomBy(-0.5),
};

/** An `about` item's `data` may carry `{ name, version }` for the built-in dialog. */
function aboutInfo(data: unknown): { name?: string; version?: string } {
	if (typeof data !== "object" || data === null) return {};
	const { name, version } = data as Record<string, unknown>;
	return {
		name: typeof name === "string" ? name : undefined,
		version: typeof version === "string" ? version : undefined,
	};
}

function isSelectPayload(value: unknown): value is MenuSelectPayload {
	if (typeof value !== "object" || value === null) return false;
	const { version, path } = value as Partial<MenuSelectPayload>;
	return (
		typeof version === "number" &&
		Array.isArray(path) &&
		path.every((index) => Number.isInteger(index) && index >= 0)
	);
}

type Attached = { unsubscribe: () => void; send: () => void };

/**
 * Creates a menu on any runtime with a `MenuHost`. Use `createMenu` from
 * `electromenu/electron` or `electromenu/electrobun` for those runtimes.
 */
export function createMenu<W, T>(
	host: MenuHost<W, T>,
	items: MenuItems<W>,
	options: CreateMenuOptions<W> = {},
): Electromenu<W, T> {
	const { roles, ...config } = options;
	const os = host.os ?? currentOS();
	const mode = resolveMenuMode(os, config);
	const listeners = new Set<MenuClickHandler<W>>();
	const attached = new Map<object, Attached>();
	const handledRoles = new Set(
		Object.entries(roles ?? {})
			.filter(([, handler]) => handler)
			.map(([role]) => role),
	);
	const nativeRoles = new Set(
		[...host.nativeRoles(os)].filter((role) => !handledRoles.has(role)),
	);
	const resolve = (next: MenuItems<W>) =>
		typeof next === "function" ? next({ os, mode }) : next;
	let current = resolve(items);
	let version = 0;
	let disposed = false;
	let native: NativeMenu;
	/** The items shown in webviews; select payloads index into this. */
	let webviewItems: MenuItem<W>[] = [];

	const state = (): MenuStatePayload => ({
		version,
		os,
		mode,
		items: serializeMenu(webviewItems as MenuItem[], os, (item) =>
			native.acceleratorOwners.has(originOf(item)),
		),
	});

	const runRole = (
		role: string,
		item: NormalMenuItem<W>,
		window: W | undefined,
		source: MenuClickSource,
	) => {
		const handler = roles?.[role];
		if (handler && handler({ role, item, window, source }) !== false) return;
		const builtin = builtinRoles[role];
		if (builtin) {
			builtin({
				item: item as NormalMenuItem,
				controls: window === undefined ? undefined : host.controls(window),
				host: host as unknown as MenuHost<never, never>,
			});
		} else if (!handler) {
			console.warn(`electromenu: no handler for role "${role}"`);
		}
	};

	const activate = (
		item: NormalMenuItem<W>,
		window: W | undefined,
		source: MenuClickSource,
	) => {
		if (disposed || item.submenu || item.enabled === false) return;
		const focused = window ?? host.focusedWindow();
		const role = itemRole(item as NormalMenuItem);
		if (role) {
			runRole(role, item, focused, source);
			return;
		}
		const event: MenuClickEvent<W> = {
			item,
			action: itemAction(item as NormalMenuItem),
			data: item.data,
			window: focused,
			source,
		};
		for (const listener of [item.click?.bind(item), ...listeners]) {
			try {
				listener?.(event);
			} catch (error) {
				console.error("electromenu: error in click handler", error);
			}
		}
	};

	const onNativeClick = (id: number, window: W | undefined) => {
		const item = native.targets.get(id);
		if (item) activate(item as NormalMenuItem<W>, window, "native");
	};

	const install = () => {
		native = buildNativeMenu(current as MenuItem[], {
			os,
			mode,
			nativeRoles,
		});
		webviewItems = placeItems(current, os, "webview", mode);
		host.setNativeMenu(native.items, { os, onClick: onNativeClick });
	};

	const handleSelect = (payload: unknown, window: W | undefined) => {
		if (!isSelectPayload(payload)) return;
		// Ignore clicks on a menu that has since been replaced.
		if (payload.version !== version) return;
		const shown = itemAtPath(webviewItems, payload.path);
		const item = shown && originOf(shown);
		if (item && item.type !== "separator") activate(item, window, "webview");
	};

	const sendState = (connection: MenuConnection<W>) => {
		try {
			connection.send(MENU_STATE_MESSAGE, state());
		} catch {
			// The view isn't loaded yet; it asks for the state once it is.
		}
	};

	const menu: Electromenu<W, T> = {
		os,
		mode,
		get items() {
			return current;
		},
		setApplicationMenu(next) {
			if (disposed) return;
			current = resolve(next);
			version++;
			install();
			for (const { send } of attached.values()) send();
		},
		on(_name, handler) {
			listeners.add(handler);
			return () => listeners.delete(handler);
		},
		off(_name, handler) {
			listeners.delete(handler);
		},
		attach(target) {
			const connection = host.connect(target);
			if (!connection)
				throw new TypeError(
					"electromenu: can't attach to this target; pass a window or view",
				);
			const { key } = connection;
			if (!attached.has(key) && !disposed) {
				const send = () => sendState(connection);
				const unsubscribe = [
					connection.on(MENU_READY_MESSAGE, send),
					connection.on(MENU_SELECT_MESSAGE, handleSelect),
					connection.onClose?.(() => detachKey(key)),
				];
				attached.set(key, {
					send,
					unsubscribe: () => {
						for (const fn of unsubscribe) fn?.();
					},
				});
				send();
			}
			return () => menu.detach(target);
		},
		detach(target) {
			const key = host.connect(target)?.key;
			if (key) detachKey(key);
		},
		dispose() {
			for (const key of [...attached.keys()]) detachKey(key);
			listeners.clear();
			host.dispose?.();
			disposed = true;
		},
	};

	const detachKey = (key: object) => {
		attached.get(key)?.unsubscribe();
		attached.delete(key);
	};

	install();
	return menu;
}
