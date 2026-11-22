import { defineConfig, type UserConfig } from "tsdown";

const baseConfig = {
	format: "esm",
	dts: true,
	treeshake: true,
	target: "es2024",
	fixedExtension: true,
	deps: {
		neverBundle:
			/^(electron|electrobun|react|preact|@solidjs\/web|svelte|vue)(\/.*)?$/,
	},
} satisfies UserConfig;

export default defineConfig([
	{
		...baseConfig,
		entry: {
			index: "src/index.ts",
			electron: "src/electron/main.ts",
			electrobun: "src/electrobun/main.ts",
		},
		platform: "node",
	},
	{
		...baseConfig,
		// Sandboxed preloads can't load ES modules, so this one is also CommonJS.
		entry: { "electron-preload": "src/electron/preload.ts" },
		format: ["esm", "cjs"],
		platform: "node",
	},
	{
		...baseConfig,
		entry: {
			webview: "src/webview/index.ts",
			"electrobun-webview": "src/electrobun/webview.ts",
			react: "src/frameworks/react.ts",
			preact: "src/frameworks/preact.ts",
			solid: "src/frameworks/solid.ts",
			svelte: "src/frameworks/svelte.ts",
			vue: "src/frameworks/vue.ts",
		},
		platform: "browser",
	},
]);
