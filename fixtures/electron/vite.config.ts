import { defineConfig } from "vite";

export default defineConfig({
	root: "src/renderer",
	base: "./",
	build: {
		emptyOutDir: true,
		outDir: "../../dist/renderer",
	},
});
