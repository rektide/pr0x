import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { $phases } from "phased-middleware/symbol.js";
import { PipelineSymbol, type ReflectMethodName } from "../pipeline.js";

export interface ChaingetPlugin extends Plugin {
	name: "chainget";
	get: PluginHandler<Cursor>;
}

/**
 * Expose `<prefix><trapName>` virtual properties (default `_chain<trapName>`, e.g. `_chainget`, `_chainset`)
 * that return the underlying `PhasedRun` pipeline for that Reflect trap.
 */
export function makeChainget(prefix = "_chain"): ChaingetPlugin {
	const getChain: PluginHandler<Cursor> = function getChain(cursor) {
		if (cursor.output != null) {
			return;
		}
		const prop = cursor.inputs[1];
		if (typeof prop !== "string" || !prop.startsWith(prefix)) {
			return;
		}
		const trapName = prop.slice(prefix.length) as ReflectMethodName;
		const pipelineSym = PipelineSymbol[trapName];
		if (pipelineSym !== undefined) {
			cursor.setOutput(cursor.phasedMiddleware[pipelineSym]);
		}
	};
	getChain[$phases] = { pipeline: "get", phase: "postrun" };

	return {
		name: "chainget",
		get: getChain,
	};
}

export const singleton: ChaingetPlugin = makeChainget();
export const chainget: ChaingetPlugin = singleton;
export default chainget;
