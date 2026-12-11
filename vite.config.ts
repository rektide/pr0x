import { defineConfig } from "vite-plus";

export default defineConfig({
	fmt: {
		useTabs: true,
		ignorePatterns: ["dist/**"],
	},
	lint: {
		options: {
			typeAware: true,
			typeCheck: true,
		},
		ignorePatterns: ["dist/**"],
	},
	pack: {
		entry: ["src/**/*.ts", "!src/**/*.d.ts"],
		format: "esm",
		fixedExtension: false,
		unbundle: true,
		dts: true,
		sourcemap: true,
		clean: true,
		exports: {
			customExports(exports) {
				const mapped: Record<string, unknown> = {
					".": exports["./prox"],
					...exports,
				};
				return mapped;
			},
		},
	},
	test: {
		environment: "node",
		include: ["test/**/*.test.ts"],
	},
});
