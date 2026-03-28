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
		target: ["esnext"],
	},
	plugins: [
		dts({
			// rollupTypes: true,
			insertTypesEntry: true,
		}),
	],
});
