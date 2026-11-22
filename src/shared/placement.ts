import { hasItems, isSeparator, tidySeparators } from "./roles.ts";
import type {
	MenuItem,
	MenuMode,
	NormalMenuItem,
	SupportedOS,
} from "./types.ts";

/** Copies made for one surface, mapped back to the item they came from. */
const origins = new WeakMap<object, { item: NormalMenuItem; index: number }>();

/** Copies an item, remembering the original and its index in its menu. */
export function copyItem<T extends NormalMenuItem>(
	item: T,
	changes: Partial<NormalMenuItem> = {},
	index?: number,
): T {
	const result = { ...item, ...changes } as T;
	const origin = origins.get(item);
	origins.set(result, {
		item: origin?.item ?? item,
		index: index ?? origin?.index ?? -1,
	});
	return result;
}

/** The item a copy was made from, or the item itself. */
export function originOf<T extends MenuItem | object>(item: T): T {
	return (origins.get(item)?.item as T | undefined) ?? item;
}

/** The index of a copy's original in its menu, or `fallback`. */
export function sourceIndexOf(item: object, fallback: number): number {
	const index = origins.get(item)?.index ?? -1;
	return index === -1 ? fallback : index;
}

function itemMode(item: MenuItem, os: SupportedOS, inherited: MenuMode) {
	return isSeparator(item) ? inherited : (item[os]?.mode ?? inherited);
}

function shownIn(mode: MenuMode, surface: "native" | "webview"): boolean {
	return mode === surface || mode === "both";
}

/**
 * The items shown in the native menu or the webview menu on an OS. `mode` is
 * the menu's mode there, which items inherit unless they override it.
 */
export function placeItems<T extends MenuItem>(
	items: readonly T[],
	os: SupportedOS,
	surface: "native" | "webview",
	mode: MenuMode,
): T[] {
	const result: T[] = [];
	items.forEach((item, index) => {
		if (isSeparator(item)) {
			result.push(item);
			return;
		}
		const resolved = itemMode(item, os, mode);
		if (item.submenu) {
			const submenu = placeItems(item.submenu, os, surface, resolved);
			const empty = !hasItems(item.submenu) && shownIn(resolved, surface);
			if (hasItems(submenu) || empty)
				result.push(copyItem(item as NormalMenuItem, { submenu }, index) as T);
		} else if (shownIn(resolved, surface)) {
			result.push(copyItem(item as NormalMenuItem, {}, index) as T);
		}
	});
	return tidySeparators(result);
}
