import Electrobun, {
	BrowserView,
	BrowserWindow,
	Updater,
} from "electrobun/main";
import { createMenu } from "../../../../src/electrobun/main.ts";
import { createFixtureMenu, macosMode } from "../../../shared/menu.ts";
import type { FixtureRPC } from "../shared/rpc.ts";

const DEV_SERVER_PORT = 5173;
const DEV_SERVER_URL = `http://localhost:${DEV_SERVER_PORT}`;

async function getMainViewUrl(): Promise<string> {
	const channel = await Updater.localInfo.channel();
	if (channel === "dev") {
		try {
			await fetch(DEV_SERVER_URL, { method: "HEAD" });
			console.log(`HMR enabled: Using Vite dev server at ${DEV_SERVER_URL}`);
			return DEV_SERVER_URL;
		} catch {
			console.log(
				"Vite dev server not running. Run 'hutch run dev:hmr' for HMR support.",
			);
		}
	}
	return "views://mainview/index.html";
}

const url = await getMainViewUrl();

const rpc = BrowserView.defineRPC<FixtureRPC>({ handlers: {} });

const mainWindow = new BrowserWindow({
	title: "electrobun-fixture",
	url,
	rpc,
	frame: {
		width: 900,
		height: 700,
		x: 200,
		y: 200,
	},
});

const fixture = createFixtureMenu("electrobun-fixture");
const menu = createMenu(Electrobun, fixture.items(), {
	macos: { mode: macosMode },
});
menu.attach(mainWindow);

menu.on("click", ({ action, data, source }) => {
	console.log("menu clicked", action, data, source);
	if (fixture.handle(action)) menu.setApplicationMenu(fixture.items());
	rpc.send.menuClicked({ action, data });
});

console.log(`Started with ${menu.mode} menu`);
