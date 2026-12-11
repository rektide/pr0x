import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { $phases } from "phased-middleware/symbol.js";
import type { Prox, Proxied } from "../prox.js";
import { makeMetaPlugin, meta, type MetaOptions } from "./meta.js";

export type EnhancerFn<T extends object = Record<PropertyKey, unknown>> = ((
	o: Proxied<T>,
	opts?: EnhanceOptions,
) => unknown) & {
	name?: string;
};

export type Enhancement<T extends object = Record<PropertyKey, unknown>> = EnhancerFn<T> | Plugin;

export interface EnhanceOptions extends MetaOptions {
	includes?: Record<string, Enhancement<any>>;
	excludes?: Enhancement<any>[];
	propertyName?: PropertyKey;
	[key: string]: unknown;
}

export interface EnhanceFn {
	(nameOrEnhancer: string | Enhancement<any>, enhancer?: Enhancement<any>): void;
	opts: EnhanceOptions;
	includes: Record<string, Enhancement<any>>;
	excludes: Enhancement<any>[];
	bless(target: Proxied<any>): void;
}

export interface EnhancePlugin extends Plugin {
	name: "enhance";
	get: PluginHandler<Cursor<Prox<any>>>;
}

function isPlugin(val: unknown): val is Plugin {
	return typeof val === "object" && val !== null;
}

function createEnhanceFn(prox: Prox<any>, opts: EnhanceOptions): EnhanceFn {
	const includes: Record<string, Enhancement<any>> = { ...opts.includes };
	const excludes: Enhancement<any>[] = [...(opts.excludes ?? [])];

	const enhance: EnhanceFn = Object.assign(
		function enhance(
			this: unknown,
			nameOrEnhancer: string | Enhancement<any>,
			enhancer?: Enhancement<any>,
		): void {
			let resolvedName: string;
			let resolvedEnhancer: Enhancement<any> | undefined = enhancer;
			if (typeof nameOrEnhancer === "function" || isPlugin(nameOrEnhancer)) {
				resolvedEnhancer = nameOrEnhancer;
				resolvedName = nameOrEnhancer.name || "anonymous";
			} else {
				resolvedName = nameOrEnhancer;
			}
			if (!resolvedEnhancer || excludes.includes(resolvedEnhancer)) {
				return;
			}
			if (includes[resolvedName]) {
				return;
			}
			includes[resolvedName] = resolvedEnhancer;
			if (isPlugin(resolvedEnhancer)) {
				prox.install(resolvedEnhancer);
			} else if (prox.proxied) {
				resolvedEnhancer.call(this, prox.proxied, opts);
			}
		},
		{
			opts,
			includes,
			excludes,
			bless(this: EnhanceFn, target: Proxied<any>): void {
				const targetEnhance = (target as Record<PropertyKey, unknown>)[
					opts.propertyName ?? "_enhance"
				] as EnhanceFn | undefined;
				if (!targetEnhance) {
					proxEnhance(target, opts);
				}
				const fn = (target as Record<PropertyKey, unknown>)[
					opts.propertyName ?? "_enhance"
				] as EnhanceFn;
				for (const [key, item] of Object.entries(this.includes)) {
					fn(key, item);
				}
			},
		},
	);

	return enhance;
}

/**
 * Create a plugin that exposes an `_enhance` method on proxied objects for adding enhancers/plugins
 * and blessing child objects with the same enhancements.
 */
export function makeEnhancePlugin(opts: EnhanceOptions = {}): EnhancePlugin {
	const propertyName = opts.propertyName ?? "_enhance";

	const getEnhance: PluginHandler<Cursor<Prox<any>>> = function getEnhance(cursor) {
		const prop = cursor.inputs[1] as PropertyKey;
		if (prop === propertyName) {
			let fn = cursor.pluginData as EnhanceFn | undefined;
			if (!fn) {
				fn = createEnhanceFn(cursor.phasedMiddleware, opts);
				cursor.pluginData = fn;
			}
			cursor.setOutput(fn);
			cursor.position = cursor.phasedRun.length;
		}
	};
	getEnhance[$phases] = { pipeline: "get", phase: "prerun" };

	return {
		name: "enhance",
		get: getEnhance,
	};
}

/**
 * Imperatively add a `_enhance` meta property to an existing proxied object.
 */
export function proxEnhance(o: Proxied<any>, opts: EnhanceOptions = {}): EnhanceFn {
	const propertyName = opts.propertyName ?? "_enhance";
	const fn = createEnhanceFn(o._prox, opts);
	meta(o, propertyName, fn, { enumerable: false, ...opts });
	return fn;
}

export const singleton: EnhancePlugin = makeEnhancePlugin();
export const enhance: EnhancePlugin = singleton;

export { makeMetaPlugin, meta, type MetaOptions };
export default enhance;
