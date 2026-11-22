import type {
	MenuItem,
	NormalMenuItem,
	SerializedMenuItem,
	SupportedOS,
} from "./types.ts";

const roleLabels: Record<string, string> = {
	about: "About",
	quit: "Quit",
	hide: "Hide",
	hideOthers: "Hide Others",
	showAll: "Show All",
	minimize: "Minimize",
	zoom: "Zoom",
	close: "Close",
	bringAllToFront: "Bring All To Front",
	enterFullScreen: "Enter Full Screen",
	exitFullScreen: "Exit Full Screen",
	toggleFullScreen: "Toggle Full Screen",
	reload: "Reload",
	forceReload: "Force Reload",
	toggleDevTools: "Toggle Developer Tools",
	resetZoom: "Actual Size",
	zoomIn: "Zoom In",
	zoomOut: "Zoom Out",
	appMenu: "App",
	windowMenu: "Window",
	helpMenu: "Help",
	undo: "Undo",
	redo: "Redo",
	cut: "Cut",
	copy: "Copy",
	paste: "Paste",
	pasteAndMatchStyle: "Paste and Match Style",
	delete: "Delete",
	selectAll: "Select All",
	startSpeaking: "Start Speaking",
	stopSpeaking: "Stop Speaking",
};

/** Electron's names for roles Electrobun spells differently. */
const roleAliases: Record<string, string> = {
	unhide: "showAll",
	front: "bringAllToFront",
	togglefullscreen: "toggleFullScreen",
	window: "windowMenu",
	help: "helpMenu",
};

export function canonicalRole(role: string): string {
	return roleAliases[role] ?? role;
}

/** Roles that only name a submenu, so they're never performed. */
export const submenuRoles = new Set(["appMenu", "windowMenu", "helpMenu"]);

const lowercaseWords = new Set(["and", "to", "of", "by", "in", "with"]);

/** The label shown for a role without one, as Electrobun's `roleLabelMap` gives it. */
export function roleLabel(role: string): string {
	const known = roleLabels[role];
	if (known) return known;
	return role
		.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
		.split(" ")
		.map((word, index) => {
			const lower = word.toLowerCase();
			if (index > 0 && lowercaseWords.has(lower)) return lower;
			return word.charAt(0).toUpperCase() + word.slice(1);
		})
		.join(" ");
}

/** Roles a webview can perform itself, without the main process. */
export const webviewRoles = new Set([
	"undo",
	"redo",
	"cut",
	"copy",
	"paste",
	"pasteAndMatchStyle",
	"delete",
	"selectAll",
	"startSpeaking",
	"stopSpeaking",
]);

/** Edit roles whose default shortcuts the browser already handles. */
export const editRoles = new Set([
	"undo",
	"redo",
	"cut",
	"copy",
	"paste",
	"pasteAndMatchStyle",
	"selectAll",
]);

/** The shortcut a role gets when it doesn't set one, as in Electron. */
export function defaultRoleAccelerator(
	role: string,
	os: SupportedOS,
): string | undefined {
	const mac = os === "macos";
	switch (role) {
		case "undo":
			return "CmdOrCtrl+Z";
		case "redo":
			return os === "win" ? "CmdOrCtrl+Y" : "CmdOrCtrl+Shift+Z";
		case "cut":
			return "CmdOrCtrl+X";
		case "copy":
			return "CmdOrCtrl+C";
		case "paste":
			return "CmdOrCtrl+V";
		case "pasteAndMatchStyle":
			return mac ? "CmdOrCtrl+Alt+Shift+V" : "CmdOrCtrl+Shift+V";
		case "selectAll":
			return "CmdOrCtrl+A";
		case "close":
			return "CmdOrCtrl+W";
		case "minimize":
			return "CmdOrCtrl+M";
		case "quit":
			return os === "win" ? undefined : "CmdOrCtrl+Q";
		case "hide":
			return mac ? "CmdOrCtrl+H" : undefined;
		case "hideOthers":
			return mac ? "CmdOrCtrl+Alt+H" : undefined;
		case "toggleFullScreen":
			return mac ? "Ctrl+Cmd+F" : "F11";
		case "reload":
			return "CmdOrCtrl+R";
		case "forceReload":
			return "CmdOrCtrl+Shift+R";
		case "toggleDevTools":
			return mac ? "Alt+Cmd+I" : "Ctrl+Shift+I";
		case "resetZoom":
			return "CmdOrCtrl+0";
		case "zoomIn":
			return "CmdOrCtrl+Plus";
		case "zoomOut":
			return "CmdOrCtrl+-";
		default:
			return undefined;
	}
}

export function isSeparator(
	item: MenuItem | SerializedMenuItem,
): item is { type: "separator" } {
	return item.type === "separator";
}

/** `&File` marks F as the access key; `&&` is a literal ampersand. */
export function parseMnemonic(label: string) {
	let text = "";
	let mnemonicIndex = -1;
	for (let i = 0; i < label.length; i++) {
		const char = label.charAt(i);
		if (char !== "&") {
			text += char;
			continue;
		}
		const next = label.charAt(i + 1);
		if (next === "&") {
			text += "&";
			i++;
		} else if (next && mnemonicIndex === -1) {
			mnemonicIndex = text.length;
		}
	}
	return { text, mnemonicIndex };
}

export function stripMnemonics(label: string): string {
	return parseMnemonic(label).text;
}

/** Drops separators at either end of a menu and collapses repeated ones. */
export function tidySeparators<T extends MenuItem>(items: readonly T[]): T[] {
	const result: T[] = [];
	for (const item of items) {
		if (
			isSeparator(item) &&
			(!result.length || isSeparator(result.at(-1) as T))
		)
			continue;
		result.push(item);
	}
	while (result.length && isSeparator(result.at(-1) as T)) result.pop();
	return result;
}

export function hasItems(items: readonly MenuItem[]): boolean {
	return items.some((item) => !isSeparator(item));
}

export function itemRole(item: NormalMenuItem): string | undefined {
	return item.role ? canonicalRole(item.role) : undefined;
}

export function itemAction(item: NormalMenuItem): string | undefined {
	return item.role ? undefined : item.action || undefined;
}

/** Whether the item shows a check mark column. */
export function isCheckable(item: NormalMenuItem): boolean {
	return (
		item.type === "checkbox" ||
		item.type === "radio" ||
		item.checked !== undefined
	);
}

export function itemAccelerator(
	item: NormalMenuItem,
	os: SupportedOS,
): string | undefined {
	const role = itemRole(item);
	return (
		item.accelerator ||
		(role && !item.submenu ? defaultRoleAccelerator(role, os) : undefined)
	);
}

/**
 * Items as sent to webviews, without `data` or `click`. Accelerators of
 * items matching `nativeAccelerator` are marked as handled by the native menu.
 */
export function serializeMenu(
	items: readonly MenuItem[],
	os: SupportedOS,
	nativeAccelerator?: (item: MenuItem) => boolean,
): SerializedMenuItem[] {
	return items.map((item): SerializedMenuItem => {
		if (isSeparator(item)) return { type: "separator" };
		const role = itemRole(item);
		const accelerator = itemAccelerator(item, os);
		return {
			type: "normal",
			label: item.label || (role ? roleLabel(role) : ""),
			...(role ? { role } : { action: itemAction(item) ?? "" }),
			tooltip: item.tooltip || undefined,
			enabled: item.enabled !== false,
			checked: Boolean(item.checked),
			visible: item.visible !== false,
			accelerator,
			...(accelerator && nativeAccelerator?.(item)
				? { nativeAccelerator: true }
				: {}),
			...(item.submenu
				? { submenu: serializeMenu(item.submenu, os, nativeAccelerator) }
				: {}),
		};
	});
}

export function itemAtPath<T extends MenuItem | SerializedMenuItem>(
	items: readonly T[],
	path: readonly number[],
): T | undefined {
	let level: readonly T[] | undefined = items;
	let item: T | undefined;
	for (const index of path) {
		if (!level) return undefined;
		item = level[index];
		if (!item || isSeparator(item)) return undefined;
		level = (item as { submenu?: T[] }).submenu;
	}
	return item;
}
