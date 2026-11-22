# electromenu

Application menus for Electron and Electrobun that work everywhere. Define one menu, and each platform shows it as either a native menu or an `<electromenu-bar>` rendered inside your webview. The same menu behaves the same way on both runtimes.

By default, macOS uses the native menu, and Windows and Linux use the webview menu, which suits frameless windows and Electrobun (which has no native menus on Linux and a limited one on Windows).

## Main process

The setup is the same on both runtimes; only the imports differ.

```ts
// Electron (once the app is ready)
import * as electron from "electron";
import { createMenu } from "electromenu/electron";

const menu = createMenu(electron, items, options);
menu.attach(new electron.BrowserWindow({ webPreferences: { preload } }));
```

```ts
// Electrobun
import Electrobun, { BrowserWindow } from "electrobun/main";
import { createMenu } from "electromenu/electrobun";

const menu = createMenu(Electrobun, items, options);
menu.attach(new BrowserWindow({ url: "views://main/index.html", rpc }));
```

```ts
const items: MenuItem[] = [
	{
		label: "&File",
		submenu: [
			{ label: "&Save", action: "save", accelerator: "CmdOrCtrl+S" },
			{ label: "Export…", click: ({ window }) => exportFrom(window) },
			{ type: "separator" },
			{ role: "quit" },
		],
	},
	{
		label: "&Edit",
		submenu: [{ role: "undo" }, { role: "redo" }, { role: "copy" }],
	},
];

const options = {
	win: { mode: "webview" },
	linux: { mode: "webview" },
	macos: { mode: "native" },
};

// Receives clicks from the native menu and from webview menus.
menu.on("click", ({ action, data, window, source }) => {
	console.log(action, data, source);
});

// Re-render the menu (e.g. to toggle `checked`), natively and in every attached view.
menu.setApplicationMenu(nextItems);
```

The mode for each OS is `"native"`, `"webview"`, `"both"`, or `"none"`. Each attached view receives the menu without `data` or `click`, which stay in the main process: clicks report back an item path, and the event carries your original item, `data`, and the window it came from.

`attach` takes a `BrowserWindow`, a `WebContentsView` or `WebContents` on Electron, and a `BrowserWindow`, `BrowserView` or RPC instance on Electrobun. Electron views detach themselves when destroyed.

### Roles

Webview menus perform these roles in the main process, and so do native menus where the runtime can't: `about`, `quit`, `close`, `hide`, `minimize`, `zoom`, `toggleFullScreen`, `enterFullScreen`, `exitFullScreen`, `reload`, `forceReload`, `toggleDevTools`, `resetZoom`, `zoomIn`, and `zoomOut`. On Windows and Linux, `about` shows a dialog with the item's `data: { name, version }`. On macOS, the native menu performs most roles itself.

Use the `roles` option to handle any other role or to override a built-in one. A handler that returns `false` falls through to the built-in behavior. Handlers run for clicks from the native menu too, where `window` is the focused window.

```ts
createMenu(electron, items, {
	roles: { about: ({ window }) => showAboutWindow(window) },
});
```

A role item without an `accelerator` gets the shortcut Electron gives it (`CmdOrCtrl+W` for `close`, `F11` for `toggleFullScreen` on Windows and Linux, and so on), on both runtimes.

### Standard menus

`standardMenu()` builds the menus users expect on each OS, laid out by its conventions. Pass the result to `createMenu` or `setApplicationMenu`; it's built for the current OS and mode.

```ts
import { createMenu, standardMenu } from "electromenu/electron";

createMenu(
	electron,
	standardMenu({
		appName: "Notes",
		version: "1.2.0",
		file: [{ label: "&New", action: "new", accelerator: "CmdOrCtrl+N" }],
		menus: [{ label: "&Format", submenu: formatItems }],
	}),
);
```

| Menu   | macOS                                                                           | Windows and Linux                                                          |
| ------ | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| App    | About, Hide, Hide Others, Show All, Quit                                        | (`app` items go in File, above Exit)                                       |
| File   | Close Window                                                                    | Close, Exit (Alt+F4 on Windows, shown but left to the OS; Ctrl+Q on Linux) |
| Edit   | Undo, Redo, Cut, Copy, Paste, Paste and Match Style, Delete, Select All, Speech | Undo, Redo, Cut, Copy, Paste, Delete, Select All                           |
| View   | Enter Full Screen (Ctrl+Cmd+F)                                                  | Full Screen (F11)                                                          |
| Window | Minimize, Zoom, Bring All to Front                                              | Only when given items                                                      |
| Help   | Only when given items (macOS adds Search)                                       | About                                                                      |

Each of `app`, `file`, `edit`, `view`, `window`, and `help` takes an array of your items, or `{ items, position: "start" | "end", macos?, win?, linux? }` to move them before or after the standard items and set where that menu is shown. `false` drops the menu. `menus` adds top-level menus after View. Without `standardMenu()`, a plain array works as before.

### Placing items

Any item can override where it's shown on each OS, in the same shape as the menu's config: `{ macos?: { mode }, win?: { mode }, linux?: { mode } }`. Items without an override use their parent's mode, and top-level items use the menu's. A submenu is shown wherever any of its items are.

```ts
{ label: "Reload", action: "reload", macos: { mode: "native" }, win: { mode: "none" } }
```

`"both"` puts an item in the native menu and the webview menu. Its shortcut is then handled by the native menu alone, so it fires once.

On macOS the menu bar holds Quit, Hide, the window commands and the edit commands (WKWebView's Cmd+C and Cmd+V go through it), and it's the only menu when no window is open. So in `"webview"` and `"none"` modes, `standardMenu()` keeps its menus there as well (`"both"` and `"native"`), along with the items you add to them unless you override that. Whatever ends up in the native menu on macOS is laid out the Mac way:

- if there's no app menu (an item with `role: "appMenu"`), one is added, and `about` and `quit` items move into it;
- an Edit menu is added if there are no edit roles, and a Window menu if there's no Window menu;
- Window and Help menus are marked as such, so macOS lists open windows and adds Help's search field;
- `&` mnemonics are removed from labels.

## Menu items

Items sit between Electron's and Electrobun's shapes, so templates from either need few changes:

| Field                                        | Notes                                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `type`                                       | `"normal"`, `"separator"`, `"submenu"`, `"checkbox"` or `"radio"`, as in Electron          |
| `label`, `accelerator`, `enabled`, `submenu` | As in both                                                                                 |
| `role`                                       | Shared role names, spelled as in Electrobun; Electron's spellings are accepted too         |
| `action`, `data`                             | As in Electrobun: reported with each click                                                 |
| `click`                                      | As in Electron, but called with the click event (`{ item, action, data, window, source }`) |
| `visible`, `checked`, `id`                   | As in Electron; `checked` doesn't toggle on click, so update it and set the menu again     |
| `tooltip`                                    | As in Electrobun                                                                           |
| `macos`, `win`, `linux`                      | Where the item is shown on each OS                                                         |

From Electron, rename `toolTip` to `tooltip`, and give `click` handlers the event instead of `(menuItem, window)`. From Electrobun, write `type: "separator"` instead of `"divider"` and `visible: false` instead of `hidden: true`.

Accelerators follow Electrobun's rules on both runtimes: `CmdOrCtrl` is Cmd on macOS and Ctrl elsewhere, a key without modifiers gets Cmd on macOS, and a bare letter gets Ctrl elsewhere.

## Webview

```html
<electromenu-bar></electromenu-bar>
```

```ts
import "electromenu/webview";
```

On Electron, also import the preload, which exposes a channel the bar finds by itself. Sandboxed preloads can't load ES modules, so bundle your preload or `require` it:

```ts
// preload.ts
import "electromenu/electron/preload";
```

On Electrobun, give the bar your view's RPC instance:

```ts
import { Electroview } from "electrobun/view";
import { electrobunChannel } from "electromenu/electrobun/webview";

const rpc = Electroview.defineRPC<MyRPC>({ handlers: {} });
new Electroview({ rpc });

document.querySelector("electromenu-bar")!.channel = electrobunChannel(rpc);
```

The bar gets its items and mode from the main process over messages named `electromenu:*`. It renders the items placed in the webview (by the mode, or by per-item overrides) and hides itself when there are none. You can also use it without a main process: set `items` (and `mode` or `config`) directly, and items' `click` handlers run in the page, or handle `menuselect` events yourself. Other runtimes can connect it through any `MenuChannel` (`send` and `on`), with a `MenuHost` for `createMenu` in the main process.

### Behavior

- **Accelerators** are registered while the menu is connected and has items, except those the native menu handles and Alt+F4 on Windows. Default edit shortcuts (Ctrl+C and so on) are shown but left to the browser.
- **Mnemonics**: `&File` underlines F once the bar is activated from the keyboard, and Alt+F opens that menu. Write `&&` for a literal ampersand.
- **Keyboard**: on Windows and Linux, pressing and releasing Alt (or pressing F10) highlights the menu bar. The arrow keys, Enter, Space, Escape, Home, End, and typeahead all work as they do in native menus.
- **Focus** stays where it was, so edit roles (`undo`, `redo`, `cut`, `copy`, `paste`, `pasteAndMatchStyle`, `delete`, `selectAll`) apply to the field you were editing. `startSpeaking` and `stopSpeaking` use the Web Speech API.
- `label`, `action`, `role`, `tooltip`, `enabled`, `checked`, `visible`, `accelerator`, `submenu`, and separators all render.

| Attribute / property   |                                                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| `channel`              | The link to the main process; defaults to the one Electron's preload exposes                   |
| `autohide`             | Hide the bar until it's activated (Alt-toggled, like VS Code's hidden menu bar)                |
| `alt-key` / `altKey`   | `auto` (default: on everywhere except macOS), `on`, or `off`                                   |
| `mode`, `config`, `os` | Force a mode, set per-OS modes, or override the detected OS (until the main process sends its) |
| `unstyled`             | Drop the default theme                                                                         |
| `extraStyles`          | CSS added to the shadow root                                                                   |
| `roleHandlers`         | Webview-side role handlers, checked before the built-in ones                                   |
| `resolvedMode`, `open` | Read-only state. The host also reflects `resolved-mode`, `active`, and `open` attributes       |

Methods: `openMenu(index?)`, `focusMenuBar()`, and `close()`.

Events (all bubble and are composed): `menuselect` (cancelable; call `preventDefault()` to stop the role or `click` from running, or the click from being forwarded), `menuopen`, `menuclose`, and `menumodechange`.

### Layout

The bar sits in the page's flow, so a page whose content follows it in normal flow needs nothing. A layout sized to the viewport (`100vh`, `100dvh`, `innerHeight`, or fixed-position panels) doesn't see the bar and would run past the bottom by its height. For those, the element keeps `--electromenu-bar-height` on `<html>` set to the height the bar takes. That's `0px` while it's empty or autohidden, since an activated `autohide` bar overlays the page instead of pushing it down. Use it the way you'd use `env(safe-area-inset-top)`:

```css
#app {
	height: calc(100dvh - var(--electromenu-bar-height, 0px));
}
.fixed-sidebar {
	top: var(--electromenu-bar-height, 0px);
}
```

The overlaid autohide bar has a solid background, `--ebm-overlay-bar-bg` (default `Canvas`).

### Styling

The default theme follows the system light/dark preference. Customize it with CSS custom properties, `::part()`, or both:

```css
electromenu-bar {
	--ebm-bar-bg: #1e1e1e;
	--ebm-menu-radius: 0;
	--ebm-item-highlight-bg: Highlight;
}
electromenu-bar::part(item highlighted) {
	color: HighlightText;
}
```

The parts are `bar`, `bar-item`, `menu`, `item`, `check`, `label`, `mnemonic`, `accelerator`, `submenu-arrow`, and `separator`. Items also get the state parts `highlighted`, `open`, `disabled`, and `checked`. See [`src/webview/styles.ts`](src/webview/styles.ts) for every variable.

## Framework types

`HTMLElementTagNameMap` is augmented automatically. For JSX and templates, import the matching types once:

```ts
import type {} from "electromenu/react"; // <electromenu-bar items={...} onmenuselect={...} />
import type {} from "electromenu/preact";
import type {} from "electromenu/solid"; // onMenuselect={...}
import type {} from "electromenu/svelte"; // onmenuselect={...}
import type {} from "electromenu/vue"; // @menuselect="..." (configure isCustomElement)
```

React 19, Preact, Solid, Svelte 5, and Vue all set `items`, `channel`, `config`, and `roleHandlers` as properties on custom elements.

## Fixtures

`fixtures/electron` and `fixtures/electrobun` run the same menu (`fixtures/shared`). Build and start them with `pnpm --filter electron-fixture dev` or `pnpm --filter electrobun-fixture dev`; set `MENU_MODE=webview`, `both` or `none` to preview other modes on macOS.
