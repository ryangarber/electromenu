import type { KnipConfig } from "knip";

export default {
	tags: ["-lintignore"],
	workspaces: {
		".": {},
		"fixtures/electrobun": {
			entry: ["src/bun/index.ts", "electrobun.config.ts", "hutch.config.ts"],
		},
	},
} satisfies KnipConfig;
