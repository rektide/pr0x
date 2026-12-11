import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { PipelineSymbol } from "../pipeline.js";

// points to the underlying unproxied last asked for _prox object
export let currentObject: unknown;

export function setCurrentObject(value: unknown): void {
	currentObject = value;
}

export interface ProxPropPlugin extends Plugin {
	name: "prox-prop";
	get: PluginHandler<Cursor>;
}

export function makeProxProp(propertyName = "_prox"): ProxPropPlugin {
	const getProxProp: PluginHandler<Cursor> = function getProxProp(cursor) {
		const propertyKey = cursor.inputs[1];
		if (propertyKey === propertyName) {
			currentObject = cursor.inputs[0];
			cursor.setOutput(cursor.phasedMiddleware); // return the prox
			cursor.position = cursor.phasedRun.length; // terminate
		}
	};
	getProxProp.phase = { pipeline: PipelineSymbol.get, phase: "prerun" };
	return {
		name: "prox-prop",
		get: getProxProp,
	};
}

export const singleton: ProxPropPlugin = makeProxProp();
export const _prox: ProxPropPlugin = singleton;
export const prox: ProxPropPlugin = singleton;
export const proxProp: ProxPropPlugin = singleton;

export default _prox;
