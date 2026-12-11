import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { $instantiate, $phases } from "phased-middleware/symbol.js";
import type { Prox, Proxied } from "../prox.js";
import { currentObject, setCurrentObject } from "./_prox.js";
import AggroData from "./aggro-data.js";
import { setWriteSuppress, writeSuppress } from "./write-fs.js";

export const setAggro: PluginHandler<Cursor<Prox<any>>> = function setAggro({
	i,
	inputs,
	phasedMiddleware: prox,
	symbol,
}) {
	let val: unknown = inputs[2];
	// weed out primitives
	if (!val) {
		return;
	}
	const type = typeof val;
	if (type !== "object" && type !== "function") {
		return;
	}

	const key = inputs[1] as PropertyKey;
	const oldCurrentObject = currentObject;
	const existingProx = (val as Partial<Proxied>)._prox;
	const existingData = existingProx?.[symbol] as AggroData | undefined;
	if (existingData && existingData.parent === prox && existingData.key === key) {
		// object already has a prox with the correct location information
		return;
	} else if (existingProx) {
		// get the underlying object via currentObject hack
		val = currentObject;
	}

	const rawObj = val as Record<PropertyKey, unknown>;
	const proxied = prox.fork(rawObj);
	const newProx = proxied._prox;
	// this assumes aggro is in the same place. default aggroprox behaves so.
	const newSymbol = newProx.symbol(i);
	if (newSymbol !== undefined) {
		// assign
		newProx[newSymbol] = new AggroData({
			key,
			parent: prox,
			parentSymbol: symbol,
		});
	}
	// restore, after having gotten some new _prox's
	setCurrentObject(oldCurrentObject);

	// swap in the new proxied object
	inputs[2] = proxied;

	// recurse, which will also recurse
	// for now, only doing a shallow pass via `in`
	const oldWriteSuppress = writeSuppress;
	setWriteSuppress(true);
	for (const o in rawObj) {
		proxied[o] = rawObj[o];
	}
	setWriteSuppress(oldWriteSuppress);
};
setAggro[$phases] = { pipeline: "set", phase: "prerun" };

export interface AggroPlugin extends Plugin {
	set: typeof setAggro;
	name: "aggro";
	[$instantiate]: true;
}

/**
 * Recursive applicator of "prox"
 * Aggro plugin will, whenever an object is assigned, ensure that that object is wrapped in a prox
 * Additionally, aggro attaches the parent & key to the new prox, that point to the aggro prox & the key where it was set.
 */
export const aggro: AggroPlugin = {
	set: setAggro,
	name: "aggro",
	[$instantiate]: true,
};
export const Aggro = aggro;
export const aggroSingleton = aggro;
export const AggroSingleton = aggro;
export const singleton = aggro;
export const Singleton = aggro;
export default aggro;
