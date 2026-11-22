import type {
	MenuConnection,
	MenuHost,
	MenuWindowControls,
} from "../core/host.ts";
import {
	type CreateMenuOptions,
	createMenu as createHostMenu,
	type Electromenu,
	type MenuItems,
} from "../core/menu.ts";
import type { NativeMenuItem } from "../core/native.ts";
import type { SupportedOS } from "../shared/types.ts";
import { isRPC, type MenuRPC, type UntypedRPC } from "./rpc.ts";

export * from "../index.ts";
export type { MenuRPC } from "./rpc.ts";

const ACTION_PREFIX = "electromenu:item:";

/** Electrobun's `ApplicationMenuItemConfig`, as this package produces it. */
export type ElectrobunMenuItem =
	| { type: "divider" }
	| {
			label: string;
			role?: string;
			action?: string;
			enabled: boolean;
			checked: boolean;
			hidden: boolean;
			tooltip?: string;
			accelerator?: string;
			submenu?: ElectrobunMenuItem[];
	  };

/** The parts of Electrobun's `BrowserWindow` the built-in roles use. */
export interface ElectrobunWindowLike {
	id: number;
	close(): void;
	hide(): void;
	minimize(): void;
	maximize(): void;
	unmaximize(): void;
	isMaximized(): boolean;
	setFullScreen(fullScreen: boolean): void;
	isFullScreen(): boolean;
	getPageZoom?(): number;
	setPageZoom?(zoom: number): void;
	readonly webview?: {
		toggleDevTools?(): void;
		executeJavascript?(js: string): void;
	};
}

/**
 * The parts of Electrobun's main-process API the menu uses: pass the
 * default export of `electrobun/main`.
 */
export interface ElectrobunLike<
	W extends ElectrobunWindowLike = ElectrobunWindowLike,
> {
	ApplicationMenu: {
		setApplicationMenu(menu: ElectrobunMenuItem[]): void;
		on(
			name: "application-menu-clicked",
			handler: (event: unknown) => void,
		): void;
	};
	BrowserWindow: { getById(id: number): W | undefined };
	Utils: {
		quit(): unknown;
		showMessageBox(options: {
			type?: "info";
			title?: string;
			message?: string;
			detail?: string;
			buttons?: string[];
		}): unknown;
	};
	events: {
		on(name: "focus" | "blur", handler: (event: unknown) => void): unknown;
		off?(name: "focus" | "blur", handler: (event: unknown) => void): unknown;
	};
}

/**
 * A `BrowserWindow`, `BrowserView`, or an RPC instance from either. Views
 * created without an `rpc` option type theirs as just `RPCWithTransport`, so
 * nested RPCs are checked when attaching rather than here.
 */
export type ElectrobunAttachTarget =
	| MenuRPC
	| { rpc?: object; windowId?: number }
	| { id: number; webview: { rpc?: object } };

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
	"enterFullScreen",
	"exitFullScreen",
	"toggleFullScreen",
]);

const otherRoles = new Set(editRoles);

const zoomStep = Math.log(1.2);

function toElectrobun(items: NativeMenuItem[]): ElectrobunMenuItem[] {
	return items.map((item): ElectrobunMenuItem => {
		if (item.type === "separator") return { type: "divider" };
		return {
			label: item.label,
			// Electrobun has no submenu roles; macOS treats the first menu as the app menu.
			...(item.submenu
				? {}
				: item.role
					? { role: item.role }
					: { action: `${ACTION_PREFIX}${item.id}` }),
			enabled: item.enabled,
			checked: Boolean(item.checked),
			hidden: !item.visible,
			...(item.tooltip ? { tooltip: item.tooltip } : {}),
			...(item.accelerator ? { accelerator: item.accelerator } : {}),
			...(item.submenu ? { submenu: toElectrobun(item.submenu) } : {}),
		};
	});
}

function idOf(value: unknown): number | undefined {
	const id = (value as { id?: unknown } | undefined)?.id;
	return typeof id === "number" ? id : undefined;
}

function resolveRPC(target: ElectrobunAttachTarget): MenuRPC | undefined {
	if (isRPC(target)) return target;
	const rpc =
		"webview" in target
			? target.webview.rpc
			: "rpc" in target
				? target.rpc
				: undefined;
	return isRPC(rpc) ? rpc : undefined;
}

function windowIdOf(target: ElectrobunAttachTarget): number | undefined {
	if ("webview" in target) return target.id;
	if ("windowId" in target && typeof target.windowId === "number")
		return target.windowId;
	return undefined;
}

/** Runs menus on Electrobun. Pass the default export of `electrobun/main`. */
export function electrobunHost<W extends ElectrobunWindowLike>(
	electrobun: ElectrobunLike<W>,
	options: { os?: SupportedOS } = {},
): MenuHost<W, ElectrobunAttachTarget> {
	const { ApplicationMenu, BrowserWindow, Utils, events } = electrobun;
	let onClick: ((id: number, window: W | undefined) => void) | undefined;
	let disposed = false;
	// Native menu clicks don't say which window was key, so track it.
	let focusedId: number | undefined;

	const onFocus = (event: unknown) => {
		focusedId = idOf((event as { data?: unknown })?.data) ?? focusedId;
	};
	const onBlur = (event: unknown) => {
		if (idOf((event as { data?: unknown })?.data) === focusedId)
			focusedId = undefined;
	};
	events.on("focus", onFocus);
	events.on("blur", onBlur);

	// Electrobun has no way to remove this listener, so it outlives `dispose`.
	ApplicationMenu.on("application-menu-clicked", (event) => {
		const action = (event as { data?: { action?: unknown } })?.data?.action;
		if (disposed || typeof action !== "string") return;
		if (!action.startsWith(ACTION_PREFIX)) return;
		onClick?.(Number(action.slice(ACTION_PREFIX.length)), undefined);
	});

	const windowById = (id: number | undefined) =>
		id === undefined ? undefined : BrowserWindow.getById(id);

	return {
		os: options.os,
		nativeRoles: (os) => (os === "macos" ? macRoles : otherRoles),
		setNativeMenu(items, context) {
			onClick = context.onClick;
			ApplicationMenu.setApplicationMenu(toElectrobun(items));
		},
		focusedWindow: () => windowById(focusedId),
		controls: (window): MenuWindowControls => ({
			close: () => window.close(),
			hide: () => window.hide(),
			minimize: () => window.minimize(),
			maximize: () => window.maximize(),
			unmaximize: () => window.unmaximize(),
			isMaximized: () => window.isMaximized(),
			setFullScreen: (value) => window.setFullScreen(value),
			isFullScreen: () => window.isFullScreen(),
			// WebKit can't bypass the cache from script, so both reload the same way.
			reload: () => window.webview?.executeJavascript?.("location.reload()"),
			toggleDevTools: () => window.webview?.toggleDevTools?.(),
			getZoomLevel: () => Math.log(window.getPageZoom?.() ?? 1) / zoomStep,
			setZoomLevel: (level) => window.setPageZoom?.(Math.exp(level * zoomStep)),
		}),
		quit: () => Utils.quit(),
		showAbout({ title, message, detail }) {
			Promise.resolve(
				Utils.showMessageBox({
					type: "info",
					title,
					message,
					detail,
					buttons: ["OK"],
				}),
			).catch(() => {});
		},
		connect(target): MenuConnection<W> | undefined {
			const rpc = resolveRPC(target);
			if (!rpc) return undefined;
			const untyped = rpc as unknown as UntypedRPC;
			const windowId = windowIdOf(target);
			return {
				key: rpc,
				send(message, payload) {
					Promise.resolve(untyped.send(message, payload)).catch(() => {});
				},
				on(message, listener) {
					// Views attached by RPC alone say which window they're in.
					const wrapped = (payload: unknown) =>
						listener(
							payload,
							windowById(
								windowId ??
									(payload as { windowId?: number } | undefined)?.windowId,
							),
						);
					untyped.addMessageListener(message, wrapped);
					return () => untyped.removeMessageListener(message, wrapped);
				},
			};
		},
		dispose() {
			disposed = true;
			onClick = undefined;
			events.off?.("focus", onFocus);
			events.off?.("blur", onBlur);
		},
	};
}

/**
 * Creates a menu on Electrobun, shown natively and in every attached
 * `<electromenu-bar>` according to each OS's mode.
 *
 * ```ts
 * import Electrobun from "electrobun/main";
 * const menu = createMenu(Electrobun, standardMenu({ appName: "Notes" }));
 * menu.attach(mainWindow);
 * ```
 */
export function createMenu<W extends ElectrobunWindowLike>(
	electrobun: ElectrobunLike<W>,
	items: MenuItems<W>,
	options?: CreateMenuOptions<W>,
): Electromenu<W, ElectrobunAttachTarget> {
	return createHostMenu(electrobunHost(electrobun), items, options);
}
