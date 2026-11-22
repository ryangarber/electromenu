import { copyItem, originOf, placeItems } from "../shared/placement.ts";
import {
	editRoles,
	hasItems,
	isCheckable,
	isSeparator,
	itemAccelerator,
	itemRole,
	roleLabel,
	stripMnemonics,
	submenuRoles,
	tidySeparators,
} from "../shared/roles.ts";
import type {
	MenuItem,
	MenuMode,
	NormalMenuItem,
	SupportedOS,
} from "../shared/types.ts";

type Item = MenuItem;
type NormalItem = NormalMenuItem;

/** A native menu item, for a `MenuHost` to convert to its runtime's format. */
export type NativeMenuItem =
	| { type: "separator" }
	| {
			type: "normal";
			label: string;
			/**
			 * A role for the runtime to perform: one of the host's `nativeRoles`
			 * on items, or `appMenu`, `windowMenu` or `helpMenu` on submenus.
			 */
			role?: string;
			/** Set on items without a native role; report clicks on them with it. */
			id?: number;
			accelerator?: string;
			enabled: boolean;
			visible: boolean;
			/** Set on items with a check mark column. */
			checked?: boolean;
			tooltip?: string;
			submenu?: NativeMenuItem[];
	  };

export type NativeMenu = {
	items: NativeMenuItem[];
	/** Original items whose accelerators the native menu handles. */
	acceleratorOwners: Set<object>;
	/** Items clicks are reported for, by their `id`. */
	targets: Map<number, NormalItem>;
};

const separator = { type: "separator" } as const;

/** Roles that only exist in a macOS app menu, so they identify one. */
const appMenuOnlyRoles = new Set(["about", "hide", "hideOthers", "showAll"]);

function isAppMenu(item: Item | undefined, first: boolean): boolean {
	if (!item || isSeparator(item) || !item.submenu) return false;
	if (itemRole(item) === "appMenu") return true;
	return (
		first &&
		item.submenu.some(
			(child) =>
				!isSeparator(child) && appMenuOnlyRoles.has(itemRole(child) ?? ""),
		)
	);
}

function withoutRoles(
	items: readonly Item[],
	roles: ReadonlySet<string>,
	removed: NormalItem[],
): Item[] {
	const result: Item[] = [];
	for (const item of items) {
		if (isSeparator(item)) {
			result.push(item);
			continue;
		}
		const role = itemRole(item);
		if (role && roles.has(role)) {
			removed.push(item);
			continue;
		}
		if (!item.submenu) {
			result.push(item);
			continue;
		}
		const submenu = withoutRoles(item.submenu, roles, removed);
		// Drop menus that only held moved items.
		if (hasItems(submenu) || !hasItems(item.submenu))
			result.push(copyItem(item, { submenu: tidySeparators(submenu) }));
	}
	return result;
}

function containsRole(
	items: readonly Item[],
	roles: ReadonlySet<string>,
): boolean {
	return items.some(
		(item) =>
			!isSeparator(item) &&
			(roles.has(itemRole(item) ?? "") ||
				(item.submenu ? containsRole(item.submenu, roles) : false)),
	);
}

function isMenu(item: Item, label: string, role?: string): boolean {
	if (isSeparator(item) || !item.submenu) return false;
	return (
		(role !== undefined && itemRole(item) === role) ||
		stripMnemonics(item.label ?? "").toLowerCase() === label
	);
}

function stripLabels(items: readonly Item[]): Item[] {
	return items.map((item) => {
		if (isSeparator(item)) return item;
		return copyItem(item, {
			...(item.label ? { label: stripMnemonics(item.label) } : {}),
			...(item.submenu ? { submenu: stripLabels(item.submenu) } : {}),
		});
	});
}

/**
 * Lays a menu out the way macOS expects: an app menu first (built from any
 * `about` and `quit` items when there isn't one), Edit and Window menus, and
 * labels without `&` mnemonics.
 */
export function macConventions(items: readonly Item[]): Item[] {
	let result = [...items];

	const appIndex = result.findIndex((item, index) =>
		isAppMenu(item, index === 0),
	);
	if (appIndex > 0) {
		const [app] = result.splice(appIndex, 1);
		result.unshift(app as Item);
	} else if (appIndex === -1) {
		const moved: NormalItem[] = [];
		result = withoutRoles(result, new Set(["about", "quit"]), moved);
		const about = moved.find((item) => itemRole(item) === "about");
		const quit = moved.find((item) => itemRole(item) === "quit");
		result.unshift({
			label: "App",
			role: "appMenu",
			submenu: [
				...(about ? [about, separator] : []),
				{ role: "hide" },
				{ role: "hideOthers" },
				{ role: "showAll" },
				separator,
				quit
					? // "Exit" and similar labels are written for other OSes.
						copyItem(quit, {
							label: undefined,
							accelerator: quit.accelerator || "CmdOrCtrl+Q",
						})
					: { role: "quit" },
			],
		});
	}

	// WKWebView's Cmd+C/V/X/A/Z go through the main menu's edit items.
	if (!containsRole(result, editRoles)) {
		const file = result.findIndex((item) => isMenu(item, "file"));
		result.splice(file === -1 ? 1 : file + 1, 0, {
			label: "Edit",
			submenu: [
				{ role: "undo" },
				{ role: "redo" },
				separator,
				{ role: "cut" },
				{ role: "copy" },
				{ role: "paste" },
				{ role: "selectAll" },
			],
		});
	}

	if (!result.some((item) => isMenu(item, "window", "windowMenu"))) {
		const helpIndex = result.findIndex((item) =>
			isMenu(item, "help", "helpMenu"),
		);
		result.splice(helpIndex === -1 ? result.length : helpIndex, 0, {
			label: "Window",
			role: "windowMenu",
			submenu: [
				{ role: "minimize" },
				{ role: "zoom" },
				separator,
				{ role: "bringAllToFront" },
			],
		});
	}

	// Marks Window and Help so macOS lists windows and adds a search field.
	result = result.map((item) =>
		isSeparator(item) || itemRole(item)
			? item
			: isMenu(item, "window")
				? copyItem(item, { role: "windowMenu" })
				: isMenu(item, "help")
					? copyItem(item, { role: "helpMenu" })
					: item,
	);

	return stripLabels(result);
}

/**
 * The native menu for an OS and menu mode: the items placed there, laid out
 * for macOS when on it. macOS always gets a menu, since its menu bar holds
 * the app's Quit, Hide and edit commands even while the webview menu is used.
 * Roles in `nativeRoles` are left to the runtime; other roles, and items
 * without one, get an `id` to report clicks with.
 */
export function buildNativeMenu(
	items: readonly Item[],
	options: {
		os: SupportedOS;
		mode: MenuMode;
		nativeRoles: ReadonlySet<string>;
	},
): NativeMenu {
	const { os, mode, nativeRoles } = options;
	const acceleratorOwners = new Set<object>();
	const targets: NativeMenu["targets"] = new Map();

	const placed = placeItems(items, os, "native", mode);
	const layout = os === "macos" ? macConventions(placed) : placed;

	const finalize = (level: readonly Item[]): NativeMenuItem[] =>
		level.map((item): NativeMenuItem => {
			if (isSeparator(item)) return separator;
			const role = itemRole(item);
			const origin = originOf(item);
			const base = {
				type: "normal" as const,
				label: item.label || (role ? roleLabel(role) : ""),
				enabled: item.enabled !== false,
				visible: item.visible !== false,
				...(item.tooltip ? { tooltip: item.tooltip } : {}),
			};
			if (item.submenu) {
				return {
					...base,
					...(role && submenuRoles.has(role) ? { role } : {}),
					submenu: finalize(item.submenu),
				};
			}
			const accelerator = itemAccelerator(item, os);
			if (accelerator) acceleratorOwners.add(origin);
			const native = role && nativeRoles.has(role);
			if (!native) targets.set(targets.size, origin);
			return {
				...base,
				...(native ? { role } : { id: targets.size - 1 }),
				...(accelerator ? { accelerator } : {}),
				...(isCheckable(item) ? { checked: Boolean(item.checked) } : {}),
			};
		});

	return { items: finalize(layout), acceleratorOwners, targets };
}
