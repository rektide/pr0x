import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { $phases } from "phased-middleware/symbol.js";
import { describe, expect, it } from "vite-plus/test";
import { DefaultPlugins } from "../src/defaults.js";
import { PipelineSymbol } from "../src/pipeline.js";
import chainget, { makeChainget } from "../src/plugin/chainget.js";
import enhance, { type EnhanceFn, proxEnhance } from "../src/plugin/enhance.js";
import meta, { makeMetaPlugin } from "../src/plugin/meta.js";
import prox from "../src/prox.js";

describe("meta plugin", () => {
	it("exposes virtual meta properties across get, has, descriptor, and ownKeys", () => {
		const o = prox<{ real: number; _tag?: string }>(
			{ real: 1 },
			{ plugins: [...DefaultPlugins, makeMetaPlugin("_tag", "v1")] },
		);

		expect(o._tag).toBe("v1");
		expect("_tag" in o).toBe(true);
		expect(Object.getOwnPropertyDescriptor(o, "_tag")?.value).toBe("v1");
		expect(Object.keys(o)).toEqual(["real", "_tag"]);
	});

	it("supports imperative installation via meta() and non-enumerable option", () => {
		const o = prox<{ real: number; _secret?: string }>({ real: 1 });
		meta(o, "_secret", "shh", { enumerable: false });

		expect(o._secret).toBe("shh");
		expect("_secret" in o).toBe(true);
		expect(Object.keys(o)).toEqual(["real"]);
	});
});

describe("enhance plugin", () => {
	it("installs enhancer functions and phased-middleware plugins and blesses targets", () => {
		const doubleSet: PluginHandler<Cursor> = function doubleSet(cursor) {
			if (typeof cursor.inputs[2] === "number") {
				cursor.inputs[2] = cursor.inputs[2] * 2;
			}
		};
		doubleSet[$phases] = { pipeline: "set", phase: "prerun" };
		const doublePlugin: Plugin = { name: "double", set: doubleSet };

		const o = prox<{ n?: number; _enhance?: EnhanceFn }>(
			{},
			{ plugins: [...DefaultPlugins, enhance] },
		);
		o._enhance!(doublePlugin);
		o.n = 5;
		expect(o.n).toBe(10);

		const child = prox<{ n?: number; _enhance?: EnhanceFn }>({});
		o._enhance!.bless(child);
		child.n = 7;
		expect(child.n).toBe(14);
	});

	it("supports imperative proxEnhance with excludes", () => {
		const calls: string[] = [];
		function skipped(): void {
			calls.push("skipped");
		}
		function included(): void {
			calls.push("included");
		}

		const o = prox<{ _enhance?: EnhanceFn }>({});
		proxEnhance(o, { excludes: [skipped] });
		o._enhance!(skipped);
		o._enhance!(included);
		o._enhance!(included); // idempotent

		expect(calls).toEqual(["included"]);
	});
});

describe("chainget plugin", () => {
	it("exposes middleware pipelines via _chain<trapName>", () => {
		const o = prox<Record<string, unknown>>({}, { plugins: [...DefaultPlugins, chainget] });

		expect(o._chainget).toBe(o._prox[PipelineSymbol.get]);
		expect(o._chainset).toBe(o._prox[PipelineSymbol.set]);
		expect(o._chainunknown).toBeUndefined();
	});

	it("supports custom prefix", () => {
		const o = prox<Record<string, unknown>>(
			{},
			{ plugins: [...DefaultPlugins, makeChainget("$pipe_")] },
		);

		expect(o.$pipe_get).toBe(o._prox[PipelineSymbol.get]);
	});
});
