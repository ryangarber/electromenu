import type Electrobun from "electrobun/main";
import type {
	BrowserView,
	BrowserWindow,
	ApplicationMenuItemConfig as ElectrobunItem,
	RPCSchema,
} from "electrobun/main";
import type { Electroview } from "electrobun/view";
import type * as Electron from "electron";
import type {
	createMenu as createElectrobunMenu,
	ElectrobunAttachTarget,
	ElectrobunLike,
	ElectrobunMenuItem,
	MenuRPC,
} from "./electrobun/main.ts";
import type {
	createMenu as createElectronMenu,
	ElectronAttachTarget,
	ElectronLike,
} from "./electron/main.ts";
import type {} from "./frameworks/preact.ts";
import type {} from "./frameworks/react.ts";
import type {} from "./frameworks/solid.ts";
import type {} from "./frameworks/svelte.ts";
import type {} from "./frameworks/vue.ts";
import type { Electromenu } from "./index.ts";
import type { MenuItem } from "./shared/types.ts";
import type { ElectromenuBarElement } from "./webview/element.ts";

describe("types", () => {
	it("accepts Electrobun's main-process API, windows, views and RPC instances", () => {
		expectTypeOf<typeof Electrobun>().toExtend<ElectrobunLike>();
		expectTypeOf<ElectrobunMenuItem>().toExtend<ElectrobunItem>();
		expectTypeOf<BrowserView>().toExtend<ElectrobunAttachTarget>();
		expectTypeOf<BrowserWindow>().toExtend<ElectrobunAttachTarget>();

		type Schema = {
			bun: RPCSchema<{
				requests: { ping: { params: undefined; response: string } };
			}>;
			webview: RPCSchema<{ messages: { pong: string } }>;
		};
		expectTypeOf<
			ReturnType<typeof BrowserView.defineRPC<Schema>>
		>().toExtend<MenuRPC>();
		expectTypeOf<
			ReturnType<typeof Electroview.defineRPC<Schema>>
		>().toExtend<MenuRPC>();
		expectTypeOf<
			ReturnType<typeof createElectrobunMenu<BrowserWindow>>
		>().toEqualTypeOf<Electromenu<BrowserWindow, ElectrobunAttachTarget>>();
	});

	it("accepts the electron module, its windows, views and web contents", () => {
		expectTypeOf<typeof Electron>().toExtend<ElectronLike>();
		expectTypeOf<Electron.BrowserWindow>().toExtend<ElectronAttachTarget>();
		expectTypeOf<Electron.WebContentsView>().toExtend<ElectronAttachTarget>();
		expectTypeOf<Electron.WebContents>().toExtend<ElectronAttachTarget>();
		expectTypeOf<ReturnType<typeof createElectronMenu>>().toEqualTypeOf<
			Electromenu<Electron.BrowserWindow, ElectronAttachTarget>
		>();
	});

	it("takes Electron and Electrobun items with few changes", () => {
		const fromElectron = {
			label: "File",
			submenu: [
				{ label: "Save", accelerator: "CmdOrCtrl+S", click() {} },
				{ type: "separator" },
				{ role: "togglefullscreen" },
				{ label: "Wrap", type: "checkbox", checked: true, visible: false },
			],
		} satisfies MenuItem;
		const fromElectrobun = {
			label: "File",
			submenu: [
				{ label: "Save", action: "save", data: { id: 1 }, tooltip: "Saves" },
				{ role: "quit" },
			],
		} satisfies MenuItem;
		expectTypeOf(fromElectron).toExtend<MenuItem>();
		expectTypeOf(fromElectrobun).toExtend<MenuItem>();
	});

	it("registers the element with the DOM and every renderer", () => {
		expectTypeOf<
			HTMLElementTagNameMap["electromenu-bar"]
		>().toEqualTypeOf<ElectromenuBarElement>();

		type ReactProps = import("react").JSX.IntrinsicElements["electromenu-bar"];
		expectTypeOf<ReactProps>().toHaveProperty("items");
		expectTypeOf<ReactProps>().toHaveProperty("onmenuselect");

		type PreactProps =
			import("preact").JSX.IntrinsicElements["electromenu-bar"];
		expectTypeOf<PreactProps>().toHaveProperty("channel");

		type SolidProps =
			import("@solidjs/web").JSX.IntrinsicElements["electromenu-bar"];
		expectTypeOf<SolidProps>().toHaveProperty("onMenuselect");

		type SvelteProps =
			import("svelte/elements").SvelteHTMLElements["electromenu-bar"];
		expectTypeOf<SvelteProps>().toHaveProperty("onmenuselect");

		type VueComponent = import("vue").GlobalComponents["electromenu-bar"];
		expectTypeOf<InstanceType<VueComponent>["$props"]>().toHaveProperty(
			"onMenuselect",
		);
	});
});
