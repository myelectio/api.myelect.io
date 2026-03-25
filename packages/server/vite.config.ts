// import additionalModules from "@cf-wasm/plugins/vite-additional-modules";
import { cloudflare } from "@cloudflare/vite-plugin";
// import build from "@hono/vite-build/cloudflare-workers";
import devServer from "@hono/vite-dev-server";
import cloudflareAdapter from "@hono/vite-dev-server/cloudflare";
// import ssg from "@hono/vite-ssg";
// import { defaultPlugin, redirectPlugin } from "hono/ssg";
import { defineConfig } from "vite";

export default defineConfig({
	resolve: {
		tsconfigPaths: true,
	},
	plugins: [
		cloudflare(),
		devServer({
			adapter: cloudflareAdapter,
		}),
		// build({
		// 	emptyOutDir: true,
		// 	staticPaths: ["/openapi.json"],
		// }),
		// ssg({
		// 	entry: "src/index.ts",
		// 	plugins: [redirectPlugin(), defaultPlugin()],
		// }),
		// additionalModules(),
	],
});
