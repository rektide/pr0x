import type { Cursor } from "phased-middleware/cursor.js";
import { describe, expect, it } from "vite-plus/test";
import { DefaultPlugins } from "../src/defaults.js";
import makeCrud, { type CrudMeta } from "../src/plugin/crud.js";
import prox from "../src/prox.js";

describe("crud plugin", () => {
	it("emits create, update, delete, and optional read events", () => {
		const crud = makeCrud({ reads: true });
		const o = prox<{ count?: number; _crud?: CrudMeta }>(
			{},
			{ plugins: [...DefaultPlugins, crud] },
		);
		const events: unknown[][] = [];

		expect(o._crud?.evt).toBe(crud.evt);

		crud.evt.on("create", (name: PropertyKey, val: unknown) => events.push(["create", name, val]));
		crud.evt.on("update", (name: PropertyKey, val: unknown) => events.push(["update", name, val]));
		crud.evt.on("read", (name: PropertyKey, val: unknown) => events.push(["read", name, val]));
		crud.evt.on("delete", (name: PropertyKey, val: unknown) => events.push(["delete", name, val]));

		o.count = 1;
		o.count = 2;
		expect(o.count).toBe(2);
		delete o.count;

		expect(events).toEqual([
			["create", "count", 1],
			["update", "count", 2],
			["read", "count", 2],
			["delete", "count", 2],
		]);
	});

	it("supports updateOnly and ctxFul modes", () => {
		const crud = makeCrud({ updateOnly: true, ctxFul: true });
		const o = prox<{ name?: string }>({}, { plugins: [...DefaultPlugins, crud] });
		const cursors: Cursor[] = [];

		crud.evt.on("update", (cursor: Cursor) => cursors.push(cursor));
		o.name = "first";
		o.name = "second";

		expect(cursors).toHaveLength(2);
		expect(cursors[0]!.inputs[2]).toBe("first");
		expect(cursors[1]!.inputs[2]).toBe("second");
	});
});
