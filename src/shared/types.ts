export type SupportedOS = "macos" | "win" | "linux";

/**
 * Where a menu, or an item in it, is shown: the native menu bar, the
 * `<electromenu-bar>` in the webview, both, or neither.
 */
export type MenuMode = "native" | "webview" | "both" | "none";

export type MenuConfig = { [key in SupportedOS]: { mode: MenuMode } };

/**
 * Roles shared by Electron and Electrobun, with Electrobun's spelling where
 * they differ. Electron's `unhide`, `front`, `togglefullscreen`, `window` and
 * `help` are accepted too.
 */
export type MenuRole =
	| "about"
	| "quit"
	| "hide"
	| "hideOthers"
	| "showAll"
	| "minimize"
	| "zoom"
	| "close"
	| "bringAllToFront"
	| "enterFullScreen"
	| "exitFullScreen"
	| "toggleFullScreen"
	| "reload"
	| "forceReload"
	| "toggleDevTools"
	| "resetZoom"
	| "zoomIn"
	| "zoomOut"
	| "undo"
	| "redo"
	| "cut"
	| "copy"
	| "paste"
	| "pasteAndMatchStyle"
	| "delete"
	| "selectAll"
	| "startSpeaking"
	| "stopSpeaking"
	/** A top-level submenu that macOS shows as the application (app name) menu. */
	| "appMenu"
	/** A submenu that macOS treats as the Window menu, listing open windows. */
	| "windowMenu"
	/** A submenu that macOS treats as the Help menu, with its search field. */
	| "helpMenu"
	| (string & {});

/**
 * Per-OS overrides of where an item is shown, e.g. `{ macos: { mode: "both" } }`.
 * Items without one use their parent's mode, and top-level items the menu's.
 * A submenu is shown wherever any of its items are.
 */
export type MenuItemPlacement = Partial<MenuConfig>;

export type MenuClickSource = "native" | "webview";

/** Passed to `click` and to the menu's `click` listeners. */
export type MenuClickEvent<W = unknown> = {
	/** The item as configured. */
	item: NormalMenuItem<W>;
	action?: string;
	data?: unknown;
	/** The window the item was clicked in, or the focused window for native clicks. */
	window?: W;
	source: MenuClickSource;
};

type MenuItemOptions<W> = MenuItemPlacement & {
	/** `checkbox` and `radio` show a check mark column even while unchecked. */
	type?: "normal" | "submenu" | "checkbox" | "radio";
	id?: string;
	tooltip?: string;
	accelerator?: string;
	enabled?: boolean;
	visible?: boolean;
	/** Shown as is: clicks don't toggle it, so update it and set the menu again. */
	checked?: boolean;
	/** Stays in the main process; clicks report it back. */
	data?: unknown;
	submenu?: MenuItem<W>[];
};

/**
 * A menu item. Separators, `type`, `visible` and role names follow Electron;
 * `action`, `data` and `tooltip` follow Electrobun. Items have either a
 * `role` or an `action` and `click`.
 */
export type MenuItem<W = unknown> =
	| { type: "separator" }
	| (MenuItemOptions<W> & {
			label: string;
			role?: undefined;
			action?: string;
			click?(event: MenuClickEvent<W>): void;
	  })
	| (MenuItemOptions<W> & {
			label?: string;
			role: MenuRole;
			action?: undefined;
			click?: undefined;
	  });

export type NormalMenuItem<W = unknown> = Exclude<
	MenuItem<W>,
	{ type: "separator" }
>;

/** An item as sent to webviews: `data` and `click` stay in the main process. */
export type SerializedMenuItem =
	| { type: "separator" }
	| {
			type: "normal";
			label: string;
			action?: string;
			role?: string;
			tooltip?: string;
			enabled: boolean;
			checked: boolean;
			visible: boolean;
			accelerator?: string;
			/** The native menu handles `accelerator`, so the webview doesn't register it. */
			nativeAccelerator?: boolean;
			submenu?: SerializedMenuItem[];
	  };
