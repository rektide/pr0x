import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { $phases } from "phased-middleware/symbol.js";
import { Prox, type Proxied } from "../prox.js";

export interface MetaOptions {
	/**
	 * When true, avoids adding duplicate keys in `ownKeys` (always deduplicated for Proxy invariants).
	 */
	beParanoid?: boolean;
	/**
	 * Whether the meta property should be included in `ownKeys` / `Object.keys` enumeration.
	 * @default true
	 */
	enumerable?: boolean;
}

export interface MetaPlugin extends Plugin {
	name: string;
	metaName: PropertyKey;
	get: PluginHandler<Cursor>;
	has: PluginHandler<Cursor>;
	getOwnPropertyDescriptor: PluginHandler<Cursor>;
	ownKeys: PluginHandler<Cursor>;
}

/**
 * Create a plugin that exposes a virtual "meta" property on a proxied object.
 */
export function makeMetaPlugin(
	metaName: PropertyKey,
	ext: unknown,
	opts: MetaOptions = {},
): MetaPlugin {
	const enumerable = opts.enumerable ?? true;

	const getMeta: PluginHandler<Cursor> = function getMeta(cursor) {
		const prop = cursor.inputs[1] as PropertyKey;
		if (prop === metaName) {
			cursor.setOutput(ext);
			cursor.position = cursor.phasedRun.length;
		}
	};
	getMeta[$phases] = { pipeline: "get", phase: "prerun" };

	const hasMeta: PluginHandler<Cursor> = function hasMeta(cursor) {
		const prop = cursor.inputs[1] as PropertyKey;
		if (prop === metaName) {
			cursor.setOutput(true);
			cursor.position = cursor.phasedRun.length;
		}
	};
	hasMeta[$phases] = { pipeline: "has", phase: "prerun" };

	const getOwnPropertyDescriptorMeta: PluginHandler<Cursor> = function getOwnPropertyDescriptorMeta(
		cursor,
	) {
		const prop = cursor.inputs[1] as PropertyKey;
		if (prop === metaName) {
			cursor.setOutput({
				value: ext,
				writable: false,
				enumerable,
				configurable: true,
			} satisfies PropertyDescriptor);
			cursor.position = cursor.phasedRun.length;
		}
	};
	getOwnPropertyDescriptorMeta[$phases] = {
		pipeline: "getOwnPropertyDescriptor",
		phase: "prerun",
	};

	const ownKeysMeta: PluginHandler<Cursor> = function ownKeysMeta(cursor) {
		if (!enumerable) {
			return;
		}
		const keys = cursor.output as PropertyKey[] | undefined;
		if (Array.isArray(keys) && !keys.includes(metaName)) {
			keys.push(metaName);
		}
	};
	ownKeysMeta[$phases] = { pipeline: "ownKeys", phase: "postrun" };

	return {
		name: `meta:${String(metaName)}`,
		metaName,
		get: getMeta,
		has: hasMeta,
		getOwnPropertyDescriptor: getOwnPropertyDescriptorMeta,
		ownKeys: ownKeysMeta,
	};
}

function resolveProx(target: Prox<any> | Proxied<object>): Prox<any> {
	return target instanceof Prox ? target : target._prox;
}

/**
 * Install a virtual "meta" property directly onto an existing Prox or proxied object.
 */
export function meta(
	target: Prox<any> | Proxied<object>,
	metaName: PropertyKey,
	ext: unknown,
	opts: MetaOptions = {},
): MetaPlugin {
	const plugin = makeMetaPlugin(metaName, ext, opts);
	resolveProx(target).install(plugin);
	return plugin;
}

export default meta;
