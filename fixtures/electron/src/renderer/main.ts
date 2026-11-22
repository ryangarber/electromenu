import "../../../../src/webview/index.ts";
import { type FixtureClick, mountFixtureView } from "../../../shared/view.ts";

declare global {
	interface Window {
		fixture: { onClicked(listener: (click: FixtureClick) => void): void };
	}
}

// The bar connects to the main process through the preload's channel.
// biome-ignore lint/style/noNonNullAssertion: fixture
const menu = document.querySelector("electromenu-bar")!;
window.fixture.onClicked(mountFixtureView(menu));
