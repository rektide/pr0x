import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { $phases } from "phased-middleware/symbol.js";

export const $existensCreated: unique symbol = Symbol.for("prox:existens:created") as never;

export interface ExistensOptions {
	/**
	 * Factory to create the default value when a missing property is accessed.
	 * @default () => ({})
	 */
	factory?: (prop: PropertyKey, target: object) => unknown;
	/**
	 * Properties to skip auto-vivifying. By default, symbol keys are skipped.
	 */
	ignore?: PropertyKey[] | ((prop: PropertyKey) => boolean);
}

export interface ExistensPlugin extends Plugin {
	name: "existens";
	get: PluginHandler<Cursor>;
}

function shouldIgnore(prop: PropertyKey, ignore: ExistensOptions["ignore"]): boolean {
	if (typeof prop === "symbol") {
		return true;
	}
	if (typeof ignore === "function") {
		return ignore(prop);
	}
	if (Array.isArray(ignore)) {
		return ignore.includes(prop);
	}
	return false;
}

/**
 * Auto-vivifying `get` plugin: accessing an undefined property creates `{}` (or the result of `factory`)
 * on the target and returns it.
 */
export function makeExistens(opts: ExistensOptions = {}): ExistensPlugin {
	const factory = opts.factory ?? (() => ({}));

	const getExistens: PluginHandler<Cursor> = function getExistens(cursor) {
		if (cursor.output !== undefined) {
			return;
		}
		const target = cursor.inputs[0] as object;
		const prop = cursor.inputs[1] as PropertyKey;
		if (shouldIgnore(prop, opts.ignore)) {
			return;
		}
		const created = factory(prop, target);
		Reflect.set(target, prop, created);
		cursor.setOutput(created);
		cursor[$existensCreated] = true;
	};
	getExistens[$phases] = { pipeline: "get", phase: "postrun" };

	return {
		name: "existens",
		get: getExistens,
	};
}

export const singleton: ExistensPlugin = makeExistens();
export const existens: ExistensPlugin = singleton;
export default existens;
