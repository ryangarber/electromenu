import { fileURLToPath } from "node:url";
import * as electron from "electron";
import { createMenu } from "../../../../src/electron/main.ts";
import { createFixtureMenu, macosMode } from "../../../shared/menu.ts";

const { app, BrowserWindow } = electron;

// The ready event waits on top-level awaits in an ES module main, so don't use one.
app.whenReady().then(() => {
	const mainWindow = new BrowserWindow({
		title: "electron-fixture",
		width: 900,
		height: 700,
		x: 200,
		y: 200,
		webPreferences: {
			preload: fileURLToPath(new URL("../preload/index.cjs", import.meta.url)),
		},
	});
	mainWindow.loadFile(
		fileURLToPath(new URL("../renderer/index.html", import.meta.url)),
	);

	const fixture = createFixtureMenu("electron-fixture");
	const menu = createMenu(electron, fixture.items(), {
		macos: { mode: macosMode },
	});
	menu.attach(mainWindow);

	menu.on("click", ({ action, data, source, window }) => {
		console.log("menu clicked", action, data, source);
		if (fixture.handle(action)) menu.setApplicationMenu(fixture.items());
		(window ?? mainWindow).webContents.send("fixture:clicked", {
			action,
			data,
		});
	});

	console.log(`Started with ${menu.mode} menu`);
});

app.on("window-all-closed", () => {
	if (process.platform !== "darwin") app.quit();
});
