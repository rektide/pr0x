import { resolve } from "node:path";
import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { $instantiate } from "phased-middleware/symbol.js";
import type { Prox } from "../prox.js";
import { $aggro, $manager, $serializeOptions } from "../symbol.js";
import type AggroData from "./aggro-data.js";
import type { AggroPlugin } from "./aggro.js";
import ManagerSingleton, { type Manager } from "./fs/manager.js";
import serialize, { type SerializeOptions } from "./fs/serialize.js";

export let writeSuppress = false;
export function setWriteSuppress(value: boolean): void {
	writeSuppress = value;
}

export interface WriteFsOptions {
	manager?: Manager;
	aggro?: AggroPlugin;
}

export interface WriteFsData {
	path?: string;
	[$aggro]?: PropertyKey;
	[$serializeOptions]?: SerializeOptions;
	[key: PropertyKey]: unknown;
}

function isAggroData(data: unknown): data is AggroData {
	return (
		data !== null &&
		typeof data === "object" &&
		"parent" in data &&
		Boolean((data as AggroData).parent) &&
		"key" in data &&
		Boolean((data as AggroData).key)
	);
}

export class WriteFs implements Plugin {
	[$manager]: Manager;
	[$instantiate]?: boolean;
	[key: PropertyKey]: unknown;

	static findAggro(prox: Prox<any>, symbol?: PropertyKey, i?: number): PropertyKey | undefined {
		// try a symbol
		if (symbol !== undefined) {
			if (isAggroData(prox[symbol])) {
				return symbol;
			}
		}
		// try a specific index
		if (i !== undefined) {
			const idxSymbol = prox.symbol(i);
			if (idxSymbol !== undefined && isAggroData(prox[idxSymbol])) {
				return idxSymbol;
			}
		}
		// search all plugin data for something with the right shape
		for (const sym of prox.symbols) {
			if (isAggroData(prox[sym])) {
				return sym;
			}
		}
		return undefined;
	}

	constructor({ manager = ManagerSingleton }: WriteFsOptions = {}) {
		this[$manager] = manager ?? ManagerSingleton;
	}

	get manager(): Manager {
		return this[$manager];
	}

	set(cursor: Cursor<Prox<any>>): void {
		if (writeSuppress) {
			return;
		}
		const self = cursor.plugin as WriteFs;
		const [, prop, val] = cursor.inputs;
		if (typeof prop === "symbol") {
			// welp. anyone got any bright ideas?
			return;
		}

		// find $aggro
		const fsData = cursor.pluginData as WriteFsData | undefined;
		const paths: string[] = [String(prop)];
		const gotAggro = cursor.get($aggro) as PropertyKey | undefined;
		const aggroSymbol = gotAggro ?? WriteFs.findAggro(cursor.phasedMiddleware);
		const aggroData =
			aggroSymbol !== undefined
				? (cursor.phasedMiddleware[aggroSymbol] as AggroData | undefined)
				: undefined;

		if (!gotAggro && aggroSymbol !== undefined) {
			if (!fsData) {
				cursor.pluginData = {
					[$aggro]: aggroSymbol,
				} satisfies WriteFsData;
			} else {
				fsData[$aggro] = aggroSymbol;
			}
		}

		let lastProx: Prox<any> = cursor.phasedMiddleware;
		let foundPath = false;
		if (aggroData && typeof aggroData[Symbol.iterator] === "function") {
			for (const iterAggroData of aggroData) {
				const iterFsData = lastProx[cursor.symbol] as WriteFsData | undefined;
				const path = iterFsData?.path;
				if (path) {
					// this object has a concrete path specified: prepend, & stop iterating.
					paths.unshift(path);
					foundPath = true;
					break;
				}
				if (!iterAggroData.key) {
					break;
				}
				paths.unshift(String(iterAggroData.key));
				lastProx = iterAggroData.parent;
			}
		}
		if (!foundPath) {
			const rootFsData = lastProx[cursor.symbol] as WriteFsData | undefined;
			if (rootFsData?.path) {
				paths.unshift(rootFsData.path);
			}
		}

		// interpolate a leading ~ as the HOME directory
		if (paths.length > 0 && paths[0]![0] === "~" && process.env.HOME) {
			paths[0] = paths[0]!.substring(1);
			paths.unshift(process.env.HOME);
		}

		// queue task to serialize out object
		const path = resolve(...paths);
		const opts = cursor.get($serializeOptions) as SerializeOptions | undefined;
		const task = () => serialize(path, val, opts);
		self.manager.push(task);
	}

	static get name(): string {
		return "write-fs";
	}
}

(WriteFs.prototype.set as PluginHandler<Cursor<Prox<any>>>).phase = {
	pipeline: "set",
	phase: "postrun",
};

export const singleton = new WriteFs();
singleton[$instantiate] = true;
export default singleton;
