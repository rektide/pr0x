import type { CursorConstructor, PhasedMiddlewareOptions, Plugin } from "phased-middleware";
import { $plugins, $symbols } from "phased-middleware/symbol.js";
import { PipelineNames, PipelineSymbols } from "../pipeline.js";
import { Prox, type Proxied } from "../prox.js";
import { $parent } from "../symbol.js";

export type ParentResolver = (prox: Prox<any>) => Prox<any>;

export interface ParentOptionsConfig {
	recurse?: boolean | ParentResolver;
}

export interface ExtendAggroProxOptions extends ParentOptionsConfig {
	name?: string;
}

export interface AggroProxInstance<
	T extends object = Record<PropertyKey, unknown>,
> extends Prox<T> {
	readonly parent: Prox<any>;
	[$parent]: Prox<any>;
}

export type AggroProxied<T extends object = Record<PropertyKey, unknown>> = T & {
	readonly _prox: AggroProxInstance<T>;
};

export type AggroProxConstructor = new <T extends object = Record<PropertyKey, unknown>>(
	obj: T,
	parent: Prox<any>,
) => AggroProxInstance<T>;

function recurse(prox: Prox<any>): Prox<any> {
	const parent = prox[$parent] as Prox<any> | undefined;
	return parent ? recurse(parent) : prox;
}

function useParentOptions(
	parent: Prox<any>,
	extra?: Record<PropertyKey, PropertyDescriptor>,
	{ recurse: _recurse = true }: ParentOptionsConfig = {},
): PhasedMiddlewareOptions {
	// if we are a sub ... sub child of a real prox, point to that real prox, not our parent.
	// this implies that moving an object will have to re-tree all the children too, so
	// either don't move objects a lot or disable recurse
	if (_recurse) {
		parent = (typeof _recurse === "function" ? _recurse : recurse)(parent);
	}
	const mergedExtra: Record<PropertyKey, PropertyDescriptor> = {
		...extra,
		[$parent]: { value: parent },
	};
	return {
		alias: false,
		cursor: false,
		pipelines: false,
		[$plugins]: false,
		[$symbols]: false,
		extra: mergedExtra,
	};
}

export function extend(
	klass: typeof Prox = Prox,
	{ name, recurse: _recurse = true }: ExtendAggroProxOptions = {},
): AggroProxConstructor {
	const klassName = name || "Aggro" + klass.name;
	// generate a new class (of specified klassName), that borrows most state from parent.
	const wrapper = {
		[klassName]: class extends klass {
			declare [$parent]: Prox<any>;

			constructor(obj: Record<PropertyKey, unknown>, parent: Prox<any>) {
				super(obj, useParentOptions(parent, undefined, { recurse: _recurse }));
			}

			override get alias(): Record<PropertyKey, PropertyKey> | undefined {
				return this.parent.alias;
			}

			override get cursor(): CursorConstructor<any> | undefined {
				return this.parent.cursor;
			}

			get parent(): Prox<any> {
				return this[$parent];
			}

			override get pipelines(): Record<PropertyKey, readonly string[]> | undefined {
				return this.parent.pipelines;
			}

			override get plugins(): Plugin[] {
				return this.parent.plugins;
			}

			override get symbols(): PropertyKey[] {
				return this.parent.symbols;
			}
		},
	};
	const unwrapped = wrapper[klassName]!;

	// create additional getters for each pipeline too
	const pipelineGetters: PropertyDescriptorMap = {};
	for (let i = 0; i < PipelineNames.length; ++i) {
		const symbol = PipelineSymbols[i]!;
		pipelineGetters[symbol] = {
			get(this: AggroProxInstance) {
				return this.parent[symbol];
			},
		};
	}
	Object.defineProperties(unwrapped.prototype, pipelineGetters);

	return unwrapped as unknown as AggroProxConstructor;
}

let singleton: AggroProxConstructor | undefined;

export function factory(): AggroProxConstructor {
	if (!singleton) {
		singleton = extend(Prox);
	}
	return singleton;
}

export const aggroProxFactory = factory;
export const AggroProxFactory = factory;
export default factory;

export type { Proxied };
