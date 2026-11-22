import workspace from "../../package.json";
import { type MenuItem, type MenuMode, standardMenu } from "../../src/index.ts";

/** Lets the fixtures preview other modes on macOS: MENU_MODE=webview|both|none */
export const macosMode =
	(process.env.MENU_MODE as MenuMode | undefined) ?? "native";

const fileItems: MenuItem[] = [
	{ label: "&New Window", action: "new-window", accelerator: "CmdOrCtrl+N" },
	{ label: "&Open…", action: "open", accelerator: "CmdOrCtrl+O" },
	{
		label: "Open &Recent",
		submenu: [
			{
				label: "notes.md",
				action: "open-recent",
				data: { path: "~/notes.md" },
			},
			{
				label: "todo.txt",
				action: "open-recent",
				data: { path: "~/todo.txt" },
			},
		],
	},
	{ type: "separator" },
	{ label: "&Save", action: "save", accelerator: "CmdOrCtrl+S" },
	{ label: "Save &As…", action: "save-as", accelerator: "CmdOrCtrl+Shift+S" },
];

/** The same menu for every runtime; `handle` says whether to set it again. */
export function createFixtureMenu(appName: string) {
	let wordWrap = true;
	const items = () =>
		standardMenu({
			appName,
			version: workspace.version,
			file: fileItems,
			view: [
				{
					label: "&Word Wrap",
					action: "toggle-wrap",
					checked: wordWrap,
					accelerator: "Alt+Z",
					// Only in the window's menu, even while macOS mirrors View.
					macos: { mode: "webview" },
				},
				{ type: "separator" },
				{ role: "zoomIn" },
				{ role: "zoomOut" },
				{ role: "resetZoom" },
				{ type: "separator" },
				{ role: "reload" },
				{ role: "toggleDevTools" },
				{ label: "Disabled", action: "disabled", enabled: false },
			],
			menus: [
				{
					label: "&Debug",
					submenu: [
						// Only in the macOS menu bar, and nowhere on other OSes.
						{
							label: "Reload Menu",
							action: "reload-menu",
							macos: { mode: "native" },
							win: { mode: "none" },
							linux: { mode: "none" },
						},
						{
							label: "Log State",
							action: "log-state",
							click: () => console.log("word wrap:", wordWrap),
						},
					],
				},
			],
		});
	return {
		items,
		handle(action: string | undefined): boolean {
			if (action === "toggle-wrap") wordWrap = !wordWrap;
			return action === "toggle-wrap" || action === "reload-menu";
		},
	};
}
