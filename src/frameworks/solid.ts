import type { JSX } from "@solidjs/web";
import type { ElectromenuBarElement } from "../webview/element.ts";
import type {
	ElectromenuBarEvents,
	ElectromenuBarProps,
} from "../webview/props.ts";

type SolidEventProps<T> = {
	[K in keyof ElectromenuBarEvents as `on${Capitalize<K>}`]?: (
		event: JSX.EventHandlerUnion<T, ElectromenuBarEvents[K]>,
	) => void;
};

/** Solid assigns props on custom elements as properties; use `on:menuselect` for events. */
export type ElectromenuBarPropsSolid = Omit<
	JSX.HTMLAttributes<ElectromenuBarElement>,
	keyof ElectromenuBarProps
> &
	ElectromenuBarProps;

declare module "@solidjs/web" {
	namespace JSX {
		interface IntrinsicElements {
			"electromenu-bar": ElectromenuBarPropsSolid;
		}
		interface EventHandlersElement<T> extends SolidEventProps<T> {}
	}
}
