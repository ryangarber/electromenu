import type { HTMLAttributes } from "vue";
import type { ElectromenuBarElement } from "../webview/element.ts";
import type {
	ElectromenuBarEvents,
	ElectromenuBarProps,
} from "../webview/props.ts";

type VueEventProps = {
	[K in keyof ElectromenuBarEvents as `on${Capitalize<K>}`]?: (
		event: ElectromenuBarEvents[K],
	) => void;
};

/**
 * Vue sets props that exist on the element as properties. Register the tag
 * with `compilerOptions.isCustomElement` and listen with `@menuselect`.
 */
export type ElectromenuBarPropsVue = Omit<
	HTMLAttributes,
	keyof ElectromenuBarProps
> &
	ElectromenuBarProps &
	VueEventProps;

declare module "vue" {
	interface GlobalComponents {
		"electromenu-bar": new () => ElectromenuBarElement & {
			$props: ElectromenuBarPropsVue;
		};
	}
}
