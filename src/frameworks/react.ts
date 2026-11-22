import type { DetailedHTMLProps, HTMLAttributes } from "react";
import type { ElectromenuBarElement } from "../webview/element.ts";
import type {
	ElectromenuBarEventProps,
	ElectromenuBarProps,
} from "../webview/props.ts";

/** React 19 sets known properties (like `items` and `channel`) on custom elements directly. */
export type ElectromenuBarPropsReact = Omit<
	DetailedHTMLProps<
		HTMLAttributes<ElectromenuBarElement>,
		ElectromenuBarElement
	>,
	keyof ElectromenuBarProps
> &
	ElectromenuBarProps &
	ElectromenuBarEventProps;

declare module "react" {
	namespace JSX {
		interface IntrinsicElements {
			"electromenu-bar": ElectromenuBarPropsReact;
		}
	}
}
