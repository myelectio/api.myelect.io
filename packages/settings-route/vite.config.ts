import { cloudflare } from "@cloudflare/vite-plugin";
import devServer from "@hono/vite-dev-server";
import cloudflareAdapter from "@hono/vite-dev-server/cloudflare";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";
import packageJson from "./package.json";

export default defineConfig({
	build: {
		lib: {
			entry: {
				index: "src/index.ts",
			},
			formats: ["cjs", "es"],
		},
		rollupOptions: {
			external: [
				packageJson.dependencies,
				packageJson.peerDependencies,
			].flatMap(Object.keys),
		},
	},
	plugins: [
		cloudflare(),
		devServer({
			adapter: cloudflareAdapter,
		}),
		dts({
			// rollupTypes: true,
			insertTypesEntry: true,
		}),
	],
});
