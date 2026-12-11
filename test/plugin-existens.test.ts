import { describe, expect, it } from "vite-plus/test";
import { DefaultPlugins } from "../src/defaults.js";
import existens, { makeExistens } from "../src/plugin/existens.js";
import existensor, { makeExistensor } from "../src/plugin/existensor.js";
import prox, { type Proxied } from "../src/prox.js";

describe("existens & existensor plugins", () => {
	it("auto-vivifies missing properties with existens", () => {
		const o = prox<Record<string, Record<string, unknown>>>(
			{},
			{ plugins: [...DefaultPlugins, existens] },
		);

		const created = o.missing!;
		expect(created).toEqual({});
		expect(o.missing).toBe(created);
	});

	it("supports custom factory and skips symbols in existens", () => {
		const custom = makeExistens({ factory: () => [] });
		const o = prox<Record<PropertyKey, unknown>>({}, { plugins: [...DefaultPlugins, custom] });

		expect(o.list).toEqual([]);
		const sym = Symbol("untouched");
		expect(o[sym]).toBeUndefined();
	});

	it("auto-vivifies and proxies arbitrarily deep paths with existens + existensor", () => {
		const o = prox<Record<string, any>>({}, { plugins: [...DefaultPlugins, existens, existensor] });

		o.a.b.c = 42;
		expect(o.a.b.c).toBe(42);
		expect((o.a as Proxied)._prox).toBeTruthy();
		expect((o.a.b as Proxied)._prox).toBeTruthy();
	});

	it("wraps existing nested plain objects with existensor", () => {
		const plain = { existing: { nested: "hi" } };
		const o = prox(plain, { plugins: [...DefaultPlugins, existensor] });

		const wrapped = o.existing as Proxied<{ nested: string }>;
		expect(wrapped._prox).toBeTruthy();
		expect(wrapped.nested).toBe("hi");
	});

	it("respects onlyCreated option in existensor", () => {
		const plain: Record<string, any> = { preExisting: { k: 1 } };
		const o = prox(plain, {
			plugins: [...DefaultPlugins, existens, makeExistensor({ onlyCreated: true })],
		});

		expect((o.preExisting as Partial<Proxied>)._prox).toBeFalsy();
		expect((o.fresh as Proxied)._prox).toBeTruthy();
	});
});
