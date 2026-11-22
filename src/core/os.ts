import { platform } from "node:os";
import type { SupportedOS } from "../shared/types.ts";

export function currentOS(): SupportedOS {
	switch (platform()) {
		case "darwin":
			return "macos";
		case "win32":
			return "win";
		case "linux":
			return "linux";
		default:
			throw new Error(`Unsupported platform: ${platform()}`);
	}
}
