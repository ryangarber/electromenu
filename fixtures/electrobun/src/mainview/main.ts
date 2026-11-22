import { Electroview } from "electrobun/view";
import { electrobunChannel } from "../../../../src/electrobun/webview.ts";
import "../../../../src/webview/index.ts";
import { mountFixtureView } from "../../../shared/view.ts";
import type { FixtureRPC } from "../shared/rpc.ts";

// biome-ignore lint/style/noNonNullAssertion: fixture
const menu = document.querySelector("electromenu-bar")!;
const logClick = mountFixtureView(menu);

const rpc = Electroview.defineRPC<FixtureRPC>({
	handlers: { messages: { menuClicked: logClick } },
});
new Electroview({ rpc });

menu.channel = electrobunChannel(rpc);
