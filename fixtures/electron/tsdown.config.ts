import { defineConfig, type UserConfig } from "tsdown";

const base = {
	platform: "node",
	target: "node22",
	fixedExtension: true,
	clean: false,
	deps: { neverBundle: ["electron"] },
} satisfies UserConfig;

export default defineConfig([
	{ ...base, entry: { "main/index": "src/main/index.ts" }, format: "esm" },
	// Sandboxed preloads can't load ES modules.
	{
		...base,
		entry: { "preload/index": "src/preload/index.ts" },
		format: "cjs",
	},
]);
