import type { MenuItem } from "../shared/types.ts";
import {
	buildNativeMenu,
	macConventions,
	type NativeMenuItem,
} from "./native.ts";

const labels = (items: readonly (MenuItem | NativeMenuItem)[]): unknown[] =>
	items.map((item) => {
		if (item.type === "separator") return "-";
		const name = item.label || item.role;
		return item.submenu ? [name, labels(item.submenu)] : name;
	});

describe("macConventions", () => {
	it("adds app, Edit and Window menus, moving about and quit and stripping mnemonics", () => {
		const result = macConventions([
			{
				label: "&File",
				submenu: [
					{ label: "&Save", action: "save" },
					{ type: "separator" },
					{ role: "quit", label: "E&xit", accelerator: "Alt+F4" },
				],
			},
			{
				label: "&Help",
				submenu: [{ role: "about", label: "&About Notes" }],
			},
			{ label: "Rock && Roll", action: "rock" },
		]);
		expect(labels(result)).toEqual([
			[
				"App",
				["About Notes", "-", "hide", "hideOthers", "showAll", "-", "quit"],
			],
			["File", ["Save"]],
			["Edit", ["undo", "redo", "-", "cut", "copy", "paste", "selectAll"]],
			"Rock & Roll",
			["Window", ["minimize", "zoom", "-", "bringAllToFront"]],
		]);
		// Quit loses its other-OS label but keeps a custom accelerator.
		const quit =
			result[0]?.type !== "separator" ? result[0]?.submenu?.at(-1) : undefined;
		expect(quit).toEqual({ role: "quit", accelerator: "Alt+F4" });
	});

	it("keeps an existing app, Edit and Window menu and moves the app menu first", () => {
		const result = macConventions([
			{ label: "Edit", submenu: [{ role: "copy" }] },
			{ label: "Notes", role: "appMenu", submenu: [{ role: "quit" }] },
			{ label: "Windows", role: "window", submenu: [{ role: "minimize" }] },
		]);
		expect(labels(result)).toEqual([
			["Notes", ["quit"]],
			["Edit", ["copy"]],
			["Windows", ["minimize"]],
		]);
	});
});

describe("buildNativeMenu", () => {
	const items: MenuItem[] = [
		{
			label: "&File",
			submenu: [
				{ label: "Save", action: "save", accelerator: "CmdOrCtrl+S" },
				{ label: "Web", action: "web", macos: { mode: "webview" } },
				{ label: "Wrap", action: "wrap", checked: false, visible: false },
				{ role: "close" },
				{ role: "copy" },
			],
		},
	];

	it("leaves non-macOS menus as given, with ids for clicks and default role shortcuts", () => {
		const { items: native, targets } = buildNativeMenu(items, {
			os: "win",
			mode: "native",
			nativeRoles: new Set(["copy"]),
		});
		const base = { type: "normal", enabled: true, visible: true };
		expect(native).toEqual([
			{
				...base,
				label: "&File",
				submenu: [
					{ ...base, label: "Save", id: 0, accelerator: "CmdOrCtrl+S" },
					{ ...base, label: "Web", id: 1 },
					{ ...base, label: "Wrap", id: 2, visible: false, checked: false },
					{ ...base, label: "Close", id: 3, accelerator: "CmdOrCtrl+W" },
					{ ...base, label: "Copy", role: "copy", accelerator: "CmdOrCtrl+C" },
				],
			},
		]);
		const source = items[0] as { submenu: MenuItem[] };
		expect([...targets.values()]).toEqual(source.submenu.slice(0, 4));
	});

	it("records accelerator owners and leaves native roles to the runtime", () => {
		const menu = buildNativeMenu(items, {
			os: "macos",
			mode: "native",
			nativeRoles: new Set(["close", "copy"]),
		});
		const file = menu.items.find(
			(item) => item.type === "normal" && item.label === "File",
		);
		expect(labels(file?.type === "normal" ? (file.submenu ?? []) : [])).toEqual(
			["Save", "Wrap", "Close", "Copy"],
		);
		const source = items[0] as { submenu: MenuItem[] };
		expect(menu.acceleratorOwners.has(source.submenu[0] as object)).toBe(true);
		expect(menu.acceleratorOwners.has(source.submenu[3] as object)).toBe(true);
		expect(menu.acceleratorOwners.has(source.submenu[2] as object)).toBe(false);
	});

	it("gives macOS a basic menu even when nothing is placed natively", () => {
		const options = { mode: "none", nativeRoles: new Set<string>() } as const;
		const { items: native } = buildNativeMenu(items, {
			...options,
			os: "macos",
		});
		expect(labels(native).map((menu) => (menu as unknown[])[0])).toEqual([
			"App",
			"Edit",
			"Window",
		]);
		expect(
			buildNativeMenu(items, { ...options, os: "linux", mode: "webview" })
				.items,
		).toEqual([]);
	});
});
