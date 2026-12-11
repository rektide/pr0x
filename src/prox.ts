import PhasedMiddleware, { type PhasedMiddlewareOptions } from "phased-middleware";
import { defaulter } from "./defaults.js";
import { PipelineNames, PipelineSymbols, type ReflectMethodName } from "./pipeline.js";
import AggroProx, { type AggroProxied } from "./plugin/aggro-prox.js";
import { $proxied, $target } from "./symbol.js";

export type ProxOptions = PhasedMiddlewareOptions;

export type Proxied<T extends object = Record<PropertyKey, unknown>> = T & {
	readonly _prox: Prox<T>;
};

export interface FreedProx<T extends object = Record<PropertyKey, unknown>> {
	prox: Prox<T>;
	target: T | null;
	proxied: Proxied<T> | null;
}

/**
 * prox is a proxy 'handler' instance, pointing to a specific obj
 */
export class Prox<T extends object = Record<PropertyKey, unknown>>
	extends PhasedMiddleware
	implements ProxyHandler<T>
{
	declare apply?: ProxyHandler<T>["apply"];
	declare construct?: ProxyHandler<T>["construct"];
	declare defineProperty?: ProxyHandler<T>["defineProperty"];
	declare deleteProperty?: ProxyHandler<T>["deleteProperty"];
	declare get?: ProxyHandler<T>["get"];
	declare getOwnPropertyDescriptor?: ProxyHandler<T>["getOwnPropertyDescriptor"];
	declare getPrototypeOf?: ProxyHandler<T>["getPrototypeOf"];
	declare has?: ProxyHandler<T>["has"];
	declare isExtensible?: ProxyHandler<T>["isExtensible"];
	declare ownKeys?: ProxyHandler<T>["ownKeys"];
	declare preventExtensions?: ProxyHandler<T>["preventExtensions"];
	declare set?: ProxyHandler<T>["set"];
	declare setPrototypeOf?: ProxyHandler<T>["setPrototypeOf"];

	[$target]: T | null;
	[$proxied]: Proxied<T> | null;

	/**
	 * factory method to create a new Prox around an object & return the proxied object
	 */
	static make<U extends object = Record<PropertyKey, unknown>>(
		this: void,
		obj: U = {} as U,
		opts?: ProxOptions,
	): Proxied<U> {
		const p = new Prox<U>(obj, opts);
		return p.proxied!;
	}

	constructor(target: T = {} as T, opts?: ProxOptions) {
		super(defaulter(opts));
		// these both strike me as kind of a no-no that could potentially obstruct garbage collection
		this[$target] = target;
		this[$proxied] = new Proxy(target, this) as Proxied<T>;
	}

	get target(): T | null {
		return this[$target];
	}

	get proxied(): Proxied<T> | null {
		return this[$proxied];
	}

	free(): FreedProx<T> {
		const value: FreedProx<T> = {
			prox: this,
			target: this.target,
			proxied: this.proxied,
		};
		this[$target] = null;
		this[$proxied] = null;
		return value;
	}

	/**
	 * Return a prox proxy for a new `obj`.
	 * @danger: do not `#install` after `#fork`, symbols will be out of alignment
	 */
	fork<U extends object = Record<PropertyKey, unknown>>(obj: U): AggroProxied<U> {
		const AggroProxClass = AggroProx();
		const newProx = new AggroProxClass<U>(obj, this);
		return newProx.proxied! as AggroProxied<U>;
	}
}

for (let i = 0; i < PipelineNames.length; ++i) {
	const method = PipelineNames[i]!;
	const symbol = PipelineSymbols[i]!;
	(Prox.prototype as unknown as Record<ReflectMethodName, (...args: unknown[]) => unknown>)[
		method
	] = function (this: Prox, o: unknown, ...args: unknown[]) {
		return this.exec(symbol, undefined, undefined, o, ...args);
	};
}

export const make = Prox.make;
export default Prox.make;
