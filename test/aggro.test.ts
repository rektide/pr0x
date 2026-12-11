import { describe, expect, it } from "vite-plus/test";
import { DefaultPlugins } from "../src/defaults.js";
import type AggroData from "../src/plugin/aggro-data.js";
import aggro from "../src/plugin/aggro.js";
import prox, { type Proxied } from "../src/prox.js";

const plugins = [...DefaultPlugins, aggro];

describe("aggro plugin", () => {
	it("adds prox to child", () => {
		const o = prox<{ parent: string; foo?: Record<string, unknown> }>(
			{ parent: "is me" },
			{ plugins },
		);
		const foo: Record<string, unknown> = { value: "a child" };
		expect(o._prox).toBeTruthy();
		expect(foo._prox).toBeFalsy();

		o.foo = foo;
		const fooProx = (o.foo as Proxied<typeof foo>)._prox;
		expect(fooProx).toBeTruthy();
		expect(foo._prox).toBeFalsy();

		const data = fooProx.pluginData(aggro) as AggroData;
		expect(data.parent).toBe(o._prox);
		expect(data.key).toBe("foo");
	});

	it("proxies grandchildren via aggro", () => {
		const o = prox<{ foo?: { bar?: Record<string, unknown> } }>({}, { plugins });
		expect(o._prox).toBeTruthy();

		o.foo = {};
		const grandchild: Record<string, unknown> = {};
		o.foo.bar = grandchild;

		const barProx = (o.foo.bar as Proxied<typeof grandchild>)._prox;
		expect(barProx).toBeTruthy();

		const grandData = barProx.pluginData(aggro) as AggroData;
		expect(grandData.parent).toBe((o.foo as Proxied<NonNullable<typeof o.foo>>)._prox);
		expect(grandData.key).toBe("bar");
		expect(grandchild._prox).toBeFalsy();
	});

	it("proxies child contents", () => {
		const o = prox<{ more?: { stuff: Record<string, unknown>; primitive: number } }>(
			{},
			{ plugins },
		);
		const more = {
			stuff: {},
			primitive: 42,
		};
		o.more = more;
		expect((o.more as Proxied<typeof more>)._prox).toBeTruthy();
		expect((o.more.stuff as Proxied<typeof more.stuff>)._prox).toBeTruthy();
		expect(o.more.primitive).toBe(42);
	});

	it("allows one object to be aggroed by two proxes", () => {
		const shared: Record<string, unknown> = {};
		const proxed1 = prox<{ alpha?: Record<string, unknown> }>({}, { plugins });
		const proxed2 = prox<{ omega?: Record<string, unknown> }>({}, { plugins });

		proxed1.alpha = shared;
		expect(shared._prox).toBeFalsy();
		const alphaProx = (proxed1.alpha as Proxied<typeof shared>)._prox;
		expect(alphaProx).toBeTruthy();
		const data1 = alphaProx.pluginData(aggro) as AggroData;
		expect(data1.parent).toBe(proxed1._prox);
		expect(data1.key).toBe("alpha");

		proxed2.omega = shared;
		expect(shared._prox).toBeFalsy();
		const omegaProx = (proxed2.omega as Proxied<typeof shared>)._prox;
		expect(omegaProx).toBeTruthy();
		const data2 = omegaProx.pluginData(aggro) as AggroData;
		expect(data2.parent).toBe(proxed2._prox);
		expect(data2.key).toBe("omega");

		// re-assert proxed1, which ought to remain unchanged
		const data1b = alphaProx.pluginData(aggro) as AggroData;
		expect(data1b.parent).toBe(proxed1._prox);
		expect(data1b.key).toBe("alpha");
	});
});
