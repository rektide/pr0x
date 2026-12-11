import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { $instantiate, $phases } from "phased-middleware/symbol.js";
import type { Prox } from "../prox.js";

const $logOldValue: unique symbol = Symbol.for("prox:observer-log:oldValue") as never;

export type ObserverLogType = "add" | "update" | "delete";

export interface ObserverLogEntry {
	object: unknown;
	type: ObserverLogType;
	name: PropertyKey;
	value: unknown;
	oldValue?: unknown;
}

export interface ObserverLogOptions {
	/**
	 * Virtual property name exposing the change log array on the proxied object.
	 * @default "_log"
	 */
	propertyName?: PropertyKey;
}

export interface ObserverLogPlugin extends Plugin {
	name: "observer-log";
	[$instantiate]: true;
	get: PluginHandler<Cursor<Prox<any>>>;
	preSet: PluginHandler<Cursor<Prox<any>>>;
	set: PluginHandler<Cursor<Prox<any>>>;
	preDeleteProperty: PluginHandler<Cursor<Prox<any>>>;
	deleteProperty: PluginHandler<Cursor<Prox<any>>>;
}

function getOrCreateLog(cursor: Cursor<Prox<any>>): ObserverLogEntry[] {
	let log = cursor.pluginData as ObserverLogEntry[] | undefined;
	if (!log) {
		log = [];
		cursor.pluginData = log;
	}
	return log;
}

/**
 * Plugin that records an ordered change log (`add` / `update` / `delete`) per prox instance,
 * exposed on the proxied object via `_log` (or custom `propertyName`) and `prox.pluginData(plugin)`.
 */
export function makeObserverLog(opts: ObserverLogOptions = {}): ObserverLogPlugin {
	const propertyName = opts.propertyName ?? "_log";

	const get: PluginHandler<Cursor<Prox<any>>> = function getLog(cursor) {
		const prop = cursor.inputs[1] as PropertyKey;
		if (prop === propertyName) {
			cursor.setOutput(getOrCreateLog(cursor));
			cursor.position = cursor.phasedRun.length;
		}
	};
	get[$phases] = { pipeline: "get", phase: "prerun" };

	const preSet: PluginHandler<Cursor<Prox<any>>> = function preSetLog(cursor) {
		const target = cursor.inputs[0] as object;
		const name = cursor.inputs[1] as PropertyKey;
		cursor[$logOldValue] = Reflect.get(target, name);
	};
	preSet[$phases] = { pipeline: "set", phase: "prerun" };

	const set: PluginHandler<Cursor<Prox<any>>> = function setLog(cursor) {
		const name = cursor.inputs[1] as PropertyKey;
		const value = cursor.inputs[2];
		const oldValue = cursor[$logOldValue];
		const object = cursor.phasedMiddleware.proxied ?? cursor.inputs[0];
		const entry: ObserverLogEntry =
			value === undefined
				? { object, type: "delete", name, value, oldValue }
				: oldValue === undefined
					? { object, type: "add", name, value }
					: { object, type: "update", name, value, oldValue };
		getOrCreateLog(cursor).push(entry);
	};
	set[$phases] = { pipeline: "set", phase: "postrun" };

	const preDeleteProperty: PluginHandler<Cursor<Prox<any>>> = function preDeleteLog(cursor) {
		const target = cursor.inputs[0] as object;
		const name = cursor.inputs[1] as PropertyKey;
		cursor[$logOldValue] = Reflect.get(target, name);
	};
	preDeleteProperty[$phases] = { pipeline: "deleteProperty", phase: "prerun" };

	const deleteProperty: PluginHandler<Cursor<Prox<any>>> = function deleteLog(cursor) {
		if (!cursor.output) {
			return;
		}
		const name = cursor.inputs[1] as PropertyKey;
		const oldValue = cursor[$logOldValue];
		const object = cursor.phasedMiddleware.proxied ?? cursor.inputs[0];
		getOrCreateLog(cursor).push({
			object,
			type: "delete",
			name,
			value: undefined,
			oldValue,
		});
	};
	deleteProperty[$phases] = { pipeline: "deleteProperty", phase: "postrun" };

	return {
		name: "observer-log",
		[$instantiate]: true,
		get,
		preSet,
		set,
		preDeleteProperty,
		deleteProperty,
	};
}

export const singleton: ObserverLogPlugin = makeObserverLog();
export const observerLog: ObserverLogPlugin = singleton;
export default observerLog;
