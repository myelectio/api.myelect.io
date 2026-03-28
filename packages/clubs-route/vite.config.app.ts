import { cloudflare } from "@cloudflare/vite-plugin";
import devServer from "@hono/vite-dev-server";
import cloudflareAdapter from "@hono/vite-dev-server/cloudflare";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [
		cloudflare(),
		devServer({
			adapter: cloudflareAdapter,
		}),
	],
});
