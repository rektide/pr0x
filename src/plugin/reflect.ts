import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { $phases } from "phased-middleware/symbol.js";
import { PipelineNames, type ReflectMethodName } from "../pipeline.js";
import _reflect from "../util/reflect.js";

export type ReflectPlugin = Plugin & {
	name: "reflect";
} & Record<ReflectMethodName, PluginHandler<Cursor>>;

/**
 * Lookup Reflect[method] & create a chain handler for it.
 */
export function makeHandler(method: ReflectMethodName): PluginHandler<Cursor> {
	const reflected = _reflect[method] as (...args: unknown[]) => unknown;
	const name = method + "Reflect";
	// this hack lets us, via inference, dynamically pick a friendly function name
	const tmp: Record<string, PluginHandler<Cursor>> = {
		[name]: function (context: Cursor) {
			const output = reflected(...context.inputs); // run
			context.setOutput(output); // save `output`
		},
	};
	const handler = tmp[name]!;
	handler[$phases] = { pipeline: method, phase: "run" };
	return handler;
}

/**
 * Minimal wrapper to call JavaScript's `Reflect` implementations
 */
export const reflect: ReflectPlugin = {
	name: "reflect",
} as ReflectPlugin;
export default reflect;

// iterate through all methods, creating each handler on run
for (const method of PipelineNames) {
	reflect[method] = makeHandler(method);
}
