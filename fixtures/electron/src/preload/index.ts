import "../../../../src/electron/preload.ts";
import { contextBridge, ipcRenderer } from "electron";
import type { FixtureClick } from "../../../shared/view.ts";

contextBridge.exposeInMainWorld("fixture", {
	onClicked(listener: (click: FixtureClick) => void) {
		ipcRenderer.on("fixture:clicked", (_event, click) => listener(click));
	},
});
