import { ElectromenuBarElement } from "./element.ts";

export type { Accelerator } from "../shared/accelerator.ts";
export {
	formatAccelerator,
	matchesAccelerator,
	parseAccelerator,
} from "../shared/accelerator.ts";
export { menuConfigWithDefaults, resolveMenuMode } from "../shared/mode.ts";
export type { MenuChannel } from "../shared/protocol.ts";
export type {
	MenuClickEvent,
	MenuConfig,
	MenuItem,
	MenuItemPlacement,
	MenuMode,
	MenuRole,
	NormalMenuItem,
	SerializedMenuItem,
	SupportedOS,
} from "../shared/types.ts";
export * from "./element.ts";
export { baseStyles, defaultStyles } from "./styles.ts";

declare global {
	interface HTMLElementTagNameMap {
		"electromenu-bar": ElectromenuBarElement;
	}
}

if (
	typeof customElements !== "undefined" &&
	!customElements.get(ElectromenuBarElement.tagName)
) {
	customElements.define(ElectromenuBarElement.tagName, ElectromenuBarElement);
}
