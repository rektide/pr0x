import type { Plugin, PluginHandler } from "phased-middleware";
import type { Cursor } from "phased-middleware/cursor.js";
import { $install, $phases } from "phased-middleware/symbol.js";
import type { Prox } from "../prox.js";

const $observerPre: unique symbol = Symbol.for("prox:observer:pre") as never;

export type ObserveChangeType =
	| "add"
	| "update"
	| "delete"
	| "reconfigure"
	| "setPrototype"
	| "preventExtensions";

export const ALL_OBSERVE_TYPES: readonly ObserveChangeType[] = Object.freeze([
	"add",
	"update",
	"delete",
	"reconfigure",
	"setPrototype",
	"preventExtensions",
]);

export interface ChangeRecord {
	object: unknown;
	type: ObserveChangeType;
	name?: PropertyKey;
	oldValue?: unknown;
}

export type ObserveCallback = (changes: ChangeRecord[]) => void;

interface PreTrapState {
	existed: boolean;
	oldValue: unknown;
}

/**
 * `Object.observe`-style change observer plugin for `Prox`.
 */
export class Observer implements Plugin {
	name = "observer";
	[key: PropertyKey]: unknown;

	private listeners: Map<ObserveChangeType, Set<ObserveCallback>> = new Map();
	private inSet = 0;

	/**
	 * Register a callback for the given change types (defaults to all change types).
	 * Returns an `unobserve` function to detach the callback.
	 */
	observe = (
		callback: ObserveCallback,
		acceptList: readonly ObserveChangeType[] = ALL_OBSERVE_TYPES,
	): (() => void) => {
		for (const accept of acceptList) {
			let set = this.listeners.get(accept);
			if (!set) {
				set = new Set();
				this.listeners.set(accept, set);
			}
			set.add(callback);
		}
		return () => this.unobserve(callback);
	};

	unobserve = (callback: ObserveCallback): void => {
		for (const set of this.listeners.values()) {
			set.delete(callback);
		}
	};

	private notify(record: ChangeRecord): void {
		const handlers = this.listeners.get(record.type);
		if (!handlers || handlers.size === 0) {
			return;
		}
		const batch = [record];
		for (const cb of handlers) {
			cb(batch);
		}
	}

	[$install](_context: unknown, prox: Prox<any>): void {
		if (!prox.observe) {
			prox.observe = this.observe;
		}
	}

	static uninstall(prox: Prox<any>, observer: Observer): void {
		if (prox.observe === observer.observe) {
			delete prox.observe;
		}
	}

	preSet(cursor: Cursor<Prox<any>>): void {
		const self = cursor.plugin as Observer;
		self.inSet++;
		const target = cursor.inputs[0] as object;
		const name = cursor.inputs[1] as PropertyKey;
		cursor[$observerPre] = {
			existed: Reflect.has(target, name),
			oldValue: Reflect.get(target, name),
		} satisfies PreTrapState;
	}

	set(cursor: Cursor<Prox<any>>): void {
		const self = cursor.plugin as Observer;
		self.inSet = Math.max(0, self.inSet - 1);
		const pre = cursor[$observerPre] as PreTrapState | undefined;
		const name = cursor.inputs[1] as PropertyKey;
		const newValue = cursor.inputs[2];
		const object = cursor.phasedMiddleware.proxied ?? cursor.inputs[0];

		if (!pre || !pre.existed) {
			self.notify({ object, type: "add", name });
		} else if (!Object.is(pre.oldValue, newValue)) {
			self.notify({ object, type: "update", name, oldValue: pre.oldValue });
		}
	}

	preDeleteProperty(cursor: Cursor<Prox<any>>): void {
		const target = cursor.inputs[0] as object;
		const name = cursor.inputs[1] as PropertyKey;
		cursor[$observerPre] = {
			existed: Reflect.has(target, name),
			oldValue: Reflect.get(target, name),
		} satisfies PreTrapState;
	}

	deleteProperty(cursor: Cursor<Prox<any>>): void {
		const self = cursor.plugin as Observer;
		const pre = cursor[$observerPre] as PreTrapState | undefined;
		if (!pre?.existed || !cursor.output) {
			return;
		}
		const name = cursor.inputs[1] as PropertyKey;
		const object = cursor.phasedMiddleware.proxied ?? cursor.inputs[0];
		self.notify({ object, type: "delete", name, oldValue: pre.oldValue });
	}

	preDefineProperty(cursor: Cursor<Prox<any>>): void {
		const target = cursor.inputs[0] as object;
		const name = cursor.inputs[1] as PropertyKey;
		cursor[$observerPre] = {
			existed: Reflect.has(target, name),
			oldValue: Reflect.get(target, name),
		} satisfies PreTrapState;
	}

	defineProperty(cursor: Cursor<Prox<any>>): void {
		const self = cursor.plugin as Observer;
		if (!cursor.output || self.inSet > 0) {
			return;
		}
		const pre = cursor[$observerPre] as PreTrapState | undefined;
		const name = cursor.inputs[1] as PropertyKey;
		const object = cursor.phasedMiddleware.proxied ?? cursor.inputs[0];
		if (!pre || !pre.existed) {
			self.notify({ object, type: "add", name });
		} else {
			self.notify({ object, type: "reconfigure", name, oldValue: pre.oldValue });
		}
	}

	setPrototypeOf(cursor: Cursor<Prox<any>>): void {
		const self = cursor.plugin as Observer;
		if (!cursor.output) {
			return;
		}
		const object = cursor.phasedMiddleware.proxied ?? cursor.inputs[0];
		self.notify({ object, type: "setPrototype" });
	}

	preventExtensions(cursor: Cursor<Prox<any>>): void {
		const self = cursor.plugin as Observer;
		if (!cursor.output) {
			return;
		}
		const object = cursor.phasedMiddleware.proxied ?? cursor.inputs[0];
		self.notify({ object, type: "preventExtensions" });
	}
}

(Observer.prototype.preSet as PluginHandler<Cursor<Prox<any>>>)[$phases] = {
	pipeline: "set",
	phase: "prerun",
};
(Observer.prototype.set as PluginHandler<Cursor<Prox<any>>>)[$phases] = {
	pipeline: "set",
	phase: "postrun",
};
(Observer.prototype.preDeleteProperty as PluginHandler<Cursor<Prox<any>>>)[$phases] = {
	pipeline: "deleteProperty",
	phase: "prerun",
};
(Observer.prototype.deleteProperty as PluginHandler<Cursor<Prox<any>>>)[$phases] = {
	pipeline: "deleteProperty",
	phase: "postrun",
};
(Observer.prototype.preDefineProperty as PluginHandler<Cursor<Prox<any>>>)[$phases] = {
	pipeline: "defineProperty",
	phase: "prerun",
};
(Observer.prototype.defineProperty as PluginHandler<Cursor<Prox<any>>>)[$phases] = {
	pipeline: "defineProperty",
	phase: "postrun",
};
(Observer.prototype.setPrototypeOf as PluginHandler<Cursor<Prox<any>>>)[$phases] = {
	pipeline: "setPrototypeOf",
	phase: "postrun",
};
(Observer.prototype.preventExtensions as PluginHandler<Cursor<Prox<any>>>)[$phases] = {
	pipeline: "preventExtensions",
	phase: "postrun",
};

export function makeObserver(): Observer {
	return new Observer();
}

export default Observer;
