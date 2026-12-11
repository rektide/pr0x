import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { $phases } from "phased-middleware/symbol.js";
import type { Prox, Proxied } from "../prox.js";
import { $existensCreated } from "./existens.js";

export interface ExistensorOptions {
	/**
	 * When true, only wrap objects that were freshly created by `existens`.
	 * When false (default), wraps any non-proxied object retrieved via `get`.
	 */
	onlyCreated?: boolean;
	/**
	 * Properties to skip wrapping. By default, symbol keys are skipped.
	 */
	ignore?: PropertyKey[] | ((prop: PropertyKey) => boolean);
}

export interface ExistensorPlugin extends Plugin {
	name: "existensor";
	get: PluginHandler<Cursor<Prox<any>>>;
}

function shouldIgnore(prop: PropertyKey, ignore: ExistensorOptions["ignore"]): boolean {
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
 * Recursive auto-proxying `get` plugin (pairs naturally with `existens`):
 * wraps retrieved plain objects in a forked prox and stores the wrapped proxy back on the target.
 */
export function makeExistensor(opts: ExistensorOptions = {}): ExistensorPlugin {
	const onlyCreated = opts.onlyCreated ?? false;

	const getExistensor: PluginHandler<Cursor<Prox<any>>> = function getExistensor(cursor) {
		const val = cursor.output;
		if (val === null || typeof val !== "object") {
			return;
		}
		if (onlyCreated && !cursor[$existensCreated]) {
			return;
		}
		const target = cursor.inputs[0] as object;
		const prop = cursor.inputs[1] as PropertyKey;
		if (shouldIgnore(prop, opts.ignore)) {
			return;
		}
		// Already proxied — leave as-is
		if ((val as Partial<Proxied>)._prox) {
			return;
		}
		const forked = cursor.phasedMiddleware.fork(val);
		Reflect.set(target, prop, forked);
		cursor.setOutput(forked);
	};
	getExistensor[$phases] = { pipeline: "get", phase: "postrun" };

	return {
		name: "existensor",
		get: getExistensor,
	};
}

export const singleton: ExistensorPlugin = makeExistensor();
export const existensor: ExistensorPlugin = singleton;
export default existensor;
