import type { PhasedMiddlewareOptions, Plugin } from "phased-middleware";
import cursor from "./cursor.js";
import { PhasedMiddlewarePipelines as pipelines, alias } from "./pipeline.js";
import proxProp from "./plugin/_prox.js";
import reflect from "./plugin/reflect.js";

export { pipelines };
export const Pipelines = pipelines;
export const defaultPipelines = pipelines;
export const DefaultPipelines = pipelines;

export const plugins: readonly Plugin[] = Object.freeze([proxProp, reflect]);
export const Plugins = plugins;
export const defaultPlugins = plugins;
export const DefaultPlugins = plugins;

export interface ProxDefaults extends PhasedMiddlewareOptions {
	alias: typeof alias;
	cursor: typeof cursor;
	pipelines: typeof pipelines;
	plugins: readonly Plugin[];
}

export const defaults: ProxDefaults = {
	alias,
	cursor,
	pipelines,
	plugins,
};
export default defaults;

export function defaulter(opts?: PhasedMiddlewareOptions): PhasedMiddlewareOptions {
	return { ...defaults, ...opts };
}
