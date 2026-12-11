import { EventEmitter } from "node:events";
import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { $phases } from "phased-middleware/symbol.js";
import type { Prox } from "../prox.js";

const $crudPreSet: unique symbol = Symbol.for("prox:crud:preSet") as never;
const $crudPreDelete: unique symbol = Symbol.for("prox:crud:preDelete") as never;

export interface CrudOptions {
	/**
	 * Also emit `"read"` events on `get` traps.
	 * @default false
	 */
	reads?: boolean;
	/**
	 * Always emit `"update"` on `set` instead of distinguishing `"create"` vs `"update"`.
	 * @default false
	 */
	updateOnly?: boolean;
	/**
	 * Emit the full `Cursor` object instead of `(name, value)` arguments.
	 * @default false
	 */
	ctxFul?: boolean;
	/**
	 * Optional custom `EventEmitter` instance.
	 */
	emitter?: EventEmitter;
	/**
	 * Virtual property name exposing `{ evt }` on the proxied object.
	 * @default "_crud"
	 */
	propertyName?: PropertyKey;
}

export interface CrudMeta {
	evt: EventEmitter;
}

export interface CrudPlugin extends Plugin {
	name: "crud";
	readonly evt: EventEmitter;
	preSet: PluginHandler<Cursor<Prox<any>>>;
	set: PluginHandler<Cursor<Prox<any>>>;
	preDeleteProperty: PluginHandler<Cursor<Prox<any>>>;
	deleteProperty: PluginHandler<Cursor<Prox<any>>>;
	getMeta: PluginHandler<Cursor<Prox<any>>>;
	getRead?: PluginHandler<Cursor<Prox<any>>>;
}

/**
 * Create a CRUD event-emitting plugin (`create`, `read`, `update`, `delete`) backed by `EventEmitter`.
 */
export function makeCrud(opts: CrudOptions = {}): CrudPlugin {
	const reads = Boolean(opts.reads);
	const updateOnly = Boolean(opts.updateOnly);
	const ctxFul = Boolean(opts.ctxFul);
	const evt = opts.emitter ?? new EventEmitter();
	const propertyName = opts.propertyName ?? "_crud";

	const preSet: PluginHandler<Cursor<Prox<any>>> = function preSet(cursor) {
		const target = cursor.inputs[0] as object;
		const name = cursor.inputs[1] as PropertyKey;
		cursor[$crudPreSet] = Reflect.has(target, name);
	};
	preSet[$phases] = { pipeline: "set", phase: "prerun" };

	const set: PluginHandler<Cursor<Prox<any>>> = function set(cursor) {
		const name = cursor.inputs[1] as PropertyKey;
		const val = cursor.inputs[2];
		const existed = Boolean(cursor[$crudPreSet]);
		const eventName = updateOnly || existed ? "update" : "create";
		if (ctxFul) {
			evt.emit(eventName, cursor);
		} else {
			evt.emit(eventName, name, val);
		}
	};
	set[$phases] = { pipeline: "set", phase: "postrun" };

	const preDeleteProperty: PluginHandler<Cursor<Prox<any>>> = function preDeleteProperty(cursor) {
		const target = cursor.inputs[0] as object;
		const name = cursor.inputs[1] as PropertyKey;
		cursor[$crudPreDelete] = Reflect.get(target, name);
	};
	preDeleteProperty[$phases] = { pipeline: "deleteProperty", phase: "prerun" };

	const deleteProperty: PluginHandler<Cursor<Prox<any>>> = function deleteProperty(cursor) {
		const name = cursor.inputs[1] as PropertyKey;
		const dropped = cursor[$crudPreDelete];
		if (ctxFul) {
			evt.emit("delete", cursor);
		} else {
			evt.emit("delete", name, dropped);
		}
	};
	deleteProperty[$phases] = { pipeline: "deleteProperty", phase: "postrun" };

	const getMeta: PluginHandler<Cursor<Prox<any>>> = function getMeta(cursor) {
		const prop = cursor.inputs[1] as PropertyKey;
		if (prop === propertyName) {
			cursor.setOutput({ evt } satisfies CrudMeta);
			cursor.position = cursor.phasedRun.length;
		}
	};
	getMeta[$phases] = { pipeline: "get", phase: "prerun" };

	const plugin: CrudPlugin = {
		name: "crud",
		evt,
		preSet,
		set,
		preDeleteProperty,
		deleteProperty,
		getMeta,
	};

	if (reads) {
		const getRead: PluginHandler<Cursor<Prox<any>>> = function getRead(cursor) {
			const name = cursor.inputs[1] as PropertyKey;
			if (name === propertyName || name === "_prox") {
				return;
			}
			if (ctxFul) {
				evt.emit("read", cursor);
			} else {
				evt.emit("read", name, cursor.output);
			}
		};
		getRead[$phases] = { pipeline: "get", phase: "postrun" };
		plugin.getRead = getRead;
	}

	return plugin;
}

export const crud = makeCrud;
export default makeCrud;
