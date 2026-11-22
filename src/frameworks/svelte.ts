import type { HTMLAttributes } from "svelte/elements";
import type { ElectromenuBarElement } from "../webview/element.ts";
import type {
	ElectromenuBarEventProps,
	ElectromenuBarProps,
} from "../webview/props.ts";

/** Svelte 5 sets props that exist on the element as properties. */
export type ElectromenuBarPropsSvelte = Omit<
	HTMLAttributes<ElectromenuBarElement>,
	keyof ElectromenuBarProps
> &
	ElectromenuBarProps &
	ElectromenuBarEventProps;

declare module "svelte/elements" {
	interface SvelteHTMLElements {
		"electromenu-bar": ElectromenuBarPropsSvelte;
	}
}
