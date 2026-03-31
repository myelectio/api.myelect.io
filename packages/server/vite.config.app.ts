import { cloudflare } from "@cloudflare/vite-plugin";
import devServer from "@hono/vite-dev-server";
import cloudflareAdapter from "@hono/vite-dev-server/cloudflare";
import { unwasm } from "unwasm/plugin";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
	resolve: {
		tsconfigPaths: true,
	},
	plugins: [
		...(command === "serve"
			? [
					unwasm({
						lazy: true,
					}),
				]
			: []),
		cloudflare(),
		devServer({
			adapter: cloudflareAdapter,
		}),
	],
}));
