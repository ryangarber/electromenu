import { hasItems, tidySeparators } from "../shared/roles.ts";
import type {
	MenuItem,
	MenuItemPlacement,
	MenuMode,
	MenuRole,
} from "../shared/types.ts";
import type { MenuTemplate } from "./menu.ts";

type Items<W = unknown> = MenuItem<W>[];

/**
 * Items to add to a standard menu: an array, or an object that also sets
 * where they go relative to the standard items and where the whole menu is
 * shown on each OS. `false` drops the standard menu.
 */
export type MenuSlot<W = unknown> =
	| Items<W>
	| (MenuItemPlacement & { items?: Items<W>; position?: "start" | "end" })
	| false;

export type StandardMenuOptions<W = unknown> = {
	/** Used in the About, Hide and Quit labels. */
	appName?: string;
	/** Shown by the built-in About dialog on Windows and Linux. */
	version?: string;
	/** macOS app menu; on Windows and Linux these go in File, above Exit. */
	app?: MenuSlot<W>;
	file?: MenuSlot<W>;
	edit?: MenuSlot<W>;
	view?: MenuSlot<W>;
	/** Only macOS has a standard Window menu; elsewhere it's shown when given items. */
	window?: MenuSlot<W>;
	help?: MenuSlot<W>;
	/** Extra top-level menus, placed after View. */
	menus?: Items<W>;
};

const separator = { type: "separator" } as const;

type Slot = MenuItemPlacement & {
	items: Items;
	position?: "start" | "end";
};

function normalize(slot: MenuSlot<never> | undefined): Slot | undefined {
	if (slot === false) return undefined;
	if (!slot) return { items: [] };
	if (Array.isArray(slot)) return { items: slot };
	const { items = [], ...rest } = slot;
	return { items, ...rest };
}

function around(slot: Slot, standard: Items, position: "start" | "end") {
	return (slot.position ?? position) === "start"
		? [...slot.items, separator, ...standard]
		: [...standard, separator, ...slot.items];
}

function role(
	name: MenuRole,
	extra: { label?: string; accelerator?: string; data?: unknown } = {},
): MenuItem {
	return { role: name, ...extra };
}

/**
 * The menus users expect in an app on each OS, laid out by its conventions,
 * with slots for your own items. On macOS, while the menu is shown in the
 * webview, the standard menus (and items you add to them) are also placed in
 * the native menu bar; override that per item or per slot with `macos: { mode }`.
 *
 * ```ts
 * createMenu(electron, standardMenu({ appName: "Notes", file: [newItem] }));
 * ```
 */
export function standardMenu<W = unknown>(
	options: StandardMenuOptions<W> = {},
): MenuTemplate<W> {
	return ({ os, mode }): Items<W> => {
		const { appName, version } = options;
		const named = (label: string) =>
			appName ? `${label} ${appName}` : undefined;
		const about = (label = named("About")) =>
			role("about", {
				label,
				...(appName || version ? { data: { name: appName, version } } : {}),
			});

		// macOS keeps its standard menus in the menu bar too, since that's where
		// Quit, Hide, the edit commands and window commands are expected.
		const placement: MenuItemPlacement =
			os !== "macos"
				? {}
				: mode === "webview"
					? { macos: { mode: "both" satisfies MenuMode } }
					: mode === "none"
						? { macos: { mode: "native" satisfies MenuMode } }
						: {};

		const menu = (
			label: string,
			slot: Slot | undefined,
			submenu: Items,
			extra: { role?: MenuRole } = {},
		): Items => {
			if (!slot) return [];
			const items = tidySeparators(submenu);
			if (!hasItems(items)) return [];
			const { items: _items, position: _position, ...slotPlacement } = slot;
			return [
				{
					label,
					...placement,
					...extra,
					...slotPlacement,
					submenu: items,
				} as MenuItem,
			];
		};

		const app = normalize(options.app);
		const file = normalize(options.file);
		const edit = normalize(options.edit);
		const view = normalize(options.view);
		const window = normalize(options.window);
		const help = normalize(options.help);
		const extraMenus = (options.menus ?? []) as Items;

		if (os === "macos") {
			return [
				...menu(
					appName ?? "App",
					app,
					[
						about(),
						separator,
						...(app?.items ?? []),
						separator,
						role("hide", { label: named("Hide") }),
						role("hideOthers"),
						role("showAll"),
						separator,
						role("quit", { label: named("Quit") }),
					],
					{ role: "appMenu" },
				),
				...menu(
					"File",
					file,
					file
						? around(file, [role("close", { label: "Close Window" })], "start")
						: [],
				),
				...menu(
					"Edit",
					edit,
					edit
						? around(
								edit,
								[
									role("undo"),
									role("redo"),
									separator,
									role("cut"),
									role("copy"),
									role("paste"),
									role("pasteAndMatchStyle"),
									role("delete"),
									role("selectAll"),
									separator,
									{
										label: "Speech",
										submenu: [role("startSpeaking"), role("stopSpeaking")],
									},
								],
								"end",
							)
						: [],
				),
				...menu(
					"View",
					view,
					view
						? around(
								view,
								[role("toggleFullScreen", { label: "Enter Full Screen" })],
								"start",
							)
						: [],
				),
				...extraMenus,
				...menu(
					"Window",
					window,
					window
						? around(
								window,
								[
									role("minimize"),
									role("zoom"),
									separator,
									role("bringAllToFront"),
								],
								"end",
							)
						: [],
					{ role: "windowMenu" },
				),
				...menu("Help", help, help?.items ?? [], { role: "helpMenu" }),
			];
		}

		const quit =
			os === "win"
				? role("quit", { label: "E&xit", accelerator: "Alt+F4" })
				: role("quit", { label: "&Quit" });
		const close = role("close", { label: "&Close" });

		return [
			...menu(
				"&File",
				file,
				file
					? [
							...around(file, [close], "start"),
							separator,
							...(app?.items ?? []),
							separator,
							quit,
						]
					: [],
			),
			...menu(
				"&Edit",
				edit,
				edit
					? around(
							edit,
							[
								role("undo", { label: "&Undo" }),
								role("redo", { label: "&Redo" }),
								separator,
								role("cut", { label: "Cu&t" }),
								role("copy", { label: "&Copy" }),
								role("paste", { label: "&Paste" }),
								role("delete", { label: "&Delete" }),
								separator,
								role("selectAll", { label: "Select &All" }),
							],
							"end",
						)
					: [],
			),
			...menu(
				"&View",
				view,
				view
					? around(
							view,
							[role("toggleFullScreen", { label: "&Full Screen" })],
							"start",
						)
					: [],
			),
			...extraMenus,
			...menu("&Window", window, window?.items ?? []),
			...menu(
				"&Help",
				help,
				help
					? around(
							help,
							[about(appName ? `&About ${appName}` : "&About")],
							"start",
						)
					: [],
			),
		];
	};
}
