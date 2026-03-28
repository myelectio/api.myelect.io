import { unwasm } from "unwasm/plugin";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";
import packageJson from "./package.json";

export default defineConfig({
	build: {
		lib: {
			entry: {
				index: "src/index.ts",
				schemas: "src/generated/zod/schemas/models/index.ts",
			},
			formats: ["cjs", "es"],
		},
		rollupOptions: {
			external: [
				packageJson.dependencies,
				packageJson.peerDependencies,
			].flatMap(Object.keys),
		},
		target: ["esnext"],
	},
	plugins: [
		unwasm({
			esmImport: true,
			lazy: true,
		}),
		dts({
			// rollupTypes: true,
			insertTypesEntry: true,
		}),
	],
});
