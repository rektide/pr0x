import { describe, expect, it } from "vite-plus/test";
import { DefaultPlugins } from "../src/defaults.js";
import observerLog, { type ObserverLogEntry } from "../src/plugin/observer-log.js";
import Observer, { type ChangeRecord, makeObserver } from "../src/plugin/observer.js";
import prox from "../src/prox.js";

describe("observer plugin", () => {
	it("observes add, update, delete, reconfigure, setPrototype, and preventExtensions", () => {
		const observer = makeObserver();
		const o = prox<{ a?: number; b?: string }>({}, { plugins: [...DefaultPlugins, observer] });
		const records: ChangeRecord[] = [];
		const unobserve = observer.observe((batch) => records.push(...batch));

		o.a = 1;
		o.a = 2;
		o.a = 2; // identical value should not emit update
		Object.defineProperty(o, "a", {
			value: 3,
			configurable: true,
			enumerable: true,
			writable: true,
		});
		delete o.a;
		Object.setPrototypeOf(o, null);
		Object.preventExtensions(o);

		expect(records.map((r) => r.type)).toEqual([
			"add",
			"update",
			"reconfigure",
			"delete",
			"setPrototype",
			"preventExtensions",
		]);
		expect(records[0]).toMatchObject({ type: "add", name: "a" });
		expect(records[1]).toMatchObject({ type: "update", name: "a", oldValue: 1 });
		expect(records[2]).toMatchObject({ type: "reconfigure", name: "a", oldValue: 2 });
		expect(records[3]).toMatchObject({ type: "delete", name: "a", oldValue: 3 });

		unobserve();
		expect(typeof o._prox.observe).toBe("function");
		Observer.uninstall(o._prox, observer);
		expect(o._prox.observe).toBeUndefined();
	});

	it("filters notifications by acceptList", () => {
		const observer = makeObserver();
		const o = prox<{ x?: number }>({}, { plugins: [...DefaultPlugins, observer] });
		const adds: ChangeRecord[] = [];
		observer.observe((batch) => adds.push(...batch), ["add"]);

		o.x = 10;
		o.x = 20;
		delete o.x;

		expect(adds).toHaveLength(1);
		expect(adds[0]).toMatchObject({ type: "add", name: "x" });
	});
});

describe("observer-log plugin", () => {
	it("records add, update, and delete entries on _log", () => {
		const o = prox<{ a?: number; _log?: ObserverLogEntry[] }>(
			{},
			{ plugins: [...DefaultPlugins, observerLog] },
		);

		o.a = 1;
		o.a = 2;
		o.a = undefined;
		o.a = 3;
		delete o.a;

		const log = o._log!;
		expect(log).toHaveLength(5);
		expect(log[0]).toMatchObject({ type: "add", name: "a", value: 1 });
		expect(log[1]).toMatchObject({ type: "update", name: "a", value: 2, oldValue: 1 });
		expect(log[2]).toMatchObject({ type: "delete", name: "a", value: undefined, oldValue: 2 });
		expect(log[3]).toMatchObject({ type: "add", name: "a", value: 3 });
		expect(log[4]).toMatchObject({ type: "delete", name: "a", value: undefined, oldValue: 3 });
	});

	it("isolates _log per forked prox", () => {
		const root = prox<{ a?: number; _log?: ObserverLogEntry[] }>(
			{},
			{ plugins: [...DefaultPlugins, observerLog] },
		);
		const forked = root._prox.fork<{ b?: number; _log?: ObserverLogEntry[] }>({});

		root.a = 1;
		forked.b = 2;

		expect(root._log).toHaveLength(1);
		expect(forked._log).toHaveLength(1);
		expect(root._log![0]).toMatchObject({ name: "a", value: 1 });
		expect(forked._log![0]).toMatchObject({ name: "b", value: 2 });
	});
});
