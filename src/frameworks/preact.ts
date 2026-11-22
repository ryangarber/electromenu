import type { HTMLAttributes } from "preact";
import type { ElectromenuBarElement } from "../webview/element.ts";
import type {
	ElectromenuBarEventProps,
	ElectromenuBarProps,
} from "../webview/props.ts";

export type ElectromenuBarPropsPreact = Omit<
	HTMLAttributes<ElectromenuBarElement>,
	keyof ElectromenuBarProps
> &
	ElectromenuBarProps &
	ElectromenuBarEventProps;

declare module "preact" {
	namespace JSX {
		interface IntrinsicElements {
			"electromenu-bar": ElectromenuBarPropsPreact;
		}
	}
}
