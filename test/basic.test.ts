import type { PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { describe, expect, it } from "vite-plus/test";
import make, { Prox } from "../src/prox.js";

describe("basic prox functionality", () => {
	it("can get/set from a prox", () => {
		const p = make<{ ok?: number }>();
		p.ok = 42;
		expect(p.ok).toBe(42);
		expect(p._prox).toBeTruthy();
	});

	it("prox has its own _prox", () => {
		const plain: Record<string, unknown> = {};
		const prox = new Prox(plain);
		const proxied = prox.proxied!;
		expect(proxied._prox).toBe(prox);
		expect(plain._prox).toBeFalsy();
	});

	it("prox can be dynamically modified", () => {
		const proxied = make<{ myValue?: number; hahaha?: number }>();
		proxied.myValue = 5;

		// create & install a plugin that totals up all values that are set
		let aggregate = 0;
		let n = 0;
		const aggregator: PluginHandler<Cursor> = function aggregator(cursor) {
			// we're observing a new value, so:
			aggregate += cursor.inputs[2] as number; // add 'value' to total
			++n; // register that we've seen a new value
		};
		aggregator.phase = { pipeline: "set", phase: "postrun" };

		// install
		proxied._prox.install({ get: aggregator });
		// we have not set yet so aggregate has not changed since being defined
		expect(aggregate).toBe(0);
		expect(n).toBe(0);

		// set our value and watch aggregate change
		proxied.myValue = 10;
		expect(aggregate).toBe(10);
		expect(n).toBe(1);

		proxied.myValue = 50;
		expect(aggregate).toBe(60);
		expect(n).toBe(2);

		proxied.hahaha = 30;
		expect(aggregate).toBe(90);
		expect(n).toBe(3);
	});
});
