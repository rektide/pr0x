import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { describe, expect, it } from "vite-plus/test";
import { plugins } from "../src/defaults.js";
import factory from "../src/prox.js";

interface MagicTestResult {
	pluginData: unknown;
	symbol: PropertyKey;
	symbols: PropertyKey[];
}

// modelled after _prox, but retrieves the underlying object's symbol map & pluginData
const getMagic: PluginHandler<Cursor> = function (cursor) {
	const key = cursor.inputs[1];
	if (key === "_magicTest") {
		cursor.setOutput({
			pluginData: cursor.pluginData,
			symbol: cursor.symbol,
			symbols: cursor.symbols,
		} satisfies MagicTestResult);
		cursor.position = cursor.phasedRun.length; // terminate
	}
};
getMagic.phase = { pipeline: "get", phase: "prerun" };

const setMagic: PluginHandler<Cursor> = function (cursor) {
	const key = cursor.inputs[1];
	if (key === "_magicTest") {
		cursor.pluginData = cursor.inputs[2];
		cursor.position = cursor.phasedRun.length;
		cursor.setOutput(true);
	}
};
setMagic.phase = { pipeline: "set", phase: "prerun" };

const magicTestPlugin: Plugin = {
	name: "magic-test",
	get: getMagic,
	set: setMagic,
};

describe("forking a prox", () => {
	it("can fork a prox", () => {
		const orig = factory<{ ok?: number }>();
		orig.ok = 42;
		expect(orig.ok).toBe(42);

		// this test isn't stateful, just making sure reflect continues to work
		const newObj = { ok: 99 };
		const forked = orig._prox.fork(newObj);
		expect(forked.ok).toBe(99);

		// validate some expected state
		expect(forked._prox.parent).toBe(orig._prox);
	});

	it("keeps pluginData isolated per forked prox", () => {
		const obj: { _magicTest?: unknown } = {};
		const magicPlugins = [magicTestPlugin, ...plugins];
		const proxed = factory(obj, { plugins: magicPlugins });
		const prox = proxed._prox;

		const newObj: { ok: number; _magicTest?: unknown } = { ok: 99 };
		const forked = prox.fork(newObj);
		expect(forked.ok).toBe(99);

		// validate changes on prox
		expect(proxed._prox).toBe(prox);
		expect(forked._prox.parent).toBe(prox);

		// validate clean magicTest state
		const initialProxMagic = proxed._magicTest as MagicTestResult;
		const initialForkMagic = forked._magicTest as MagicTestResult;
		expect(initialProxMagic.symbol).toBeTruthy();
		expect(initialProxMagic.pluginData).toBeFalsy();
		expect(initialForkMagic.symbol).toBeTruthy();
		expect(initialForkMagic.pluginData).toBeFalsy();

		// set forked magic data
		forked._magicTest = "magic";
		expect((proxed._magicTest as MagicTestResult).pluginData).toBeFalsy();
		expect((forked._magicTest as MagicTestResult).pluginData).toBe("magic");

		// set proxed magic data
		proxed._magicTest = "orig";
		const updatedProxMagic = proxed._magicTest as MagicTestResult;
		expect(updatedProxMagic.pluginData).toBe("orig");
		expect(prox[updatedProxMagic.symbol]).toBe("orig");
		expect((forked._magicTest as MagicTestResult).pluginData).toBe("magic");
	});
});
