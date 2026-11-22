import type { MenuChannel } from "../shared/protocol.ts";
import type {
	MenuConfig,
	MenuItem,
	MenuMode,
	MenuRole,
	SupportedOS,
} from "../shared/types.ts";
import type {
	AltKeyBehavior,
	ElectromenuBarElement,
	MenuCloseEvent,
	MenuModeChangeEvent,
	MenuOpenEvent,
	MenuSelectEvent,
	WebviewRoleHandler,
} from "./element.ts";

/** Properties and attributes shared by every renderer's `<electromenu-bar>` typings. */
export type ElectromenuBarProps = {
	items?: MenuItem[];
	config?: Partial<MenuConfig>;
	mode?: MenuMode;
	os?: SupportedOS;
	channel?: MenuChannel;
	autohide?: boolean;
	"alt-key"?: AltKeyBehavior;
	altKey?: AltKeyBehavior;
	unstyled?: boolean;
	extraStyles?: string;
	roleHandlers?: Partial<Record<MenuRole, WebviewRoleHandler>>;
};

export type ElectromenuBarEvents = {
	menuselect: MenuSelectEvent;
	menuopen: MenuOpenEvent;
	menuclose: MenuCloseEvent;
	menumodechange: MenuModeChangeEvent;
};

/** `onmenuselect`-style handler props, as React 19, Preact and Svelte 5 expect. */
export type ElectromenuBarEventProps = {
	[K in keyof ElectromenuBarEvents as `on${K}`]?: (
		event: ElectromenuBarEvents[K] & { currentTarget: ElectromenuBarElement },
	) => void;
};
