declare module "phased-middleware/symbol.js" {
	export const defaultPrefix: "phased-middleware";

	export const alias: symbol;
	export const Alias: symbol;
	export const $alias: symbol;

	export const cursor: symbol;
	export const Cursor: symbol;
	export const $cursor: symbol;

	export const install: symbol;
	export const Install: symbol;
	export const $install: symbol;

	export const instantiate: symbol;
	export const Instantiate: symbol;
	export const $instantiate: symbol;

	export const name: symbol;
	export const Name: symbol;
	export const $name: symbol;

	export const phases: unique symbol;
	export const Phases: typeof phases;
	export const $phases: typeof phases;

	export const pipelines: symbol;
	export const Pipelines: symbol;
	export const $pipelines: symbol;

	export const plugins: symbol;
	export const Plugins: symbol;
	export const $plugins: symbol;

	export const singleton: symbol;
	export const Singleton: symbol;
	export const $singleton: symbol;

	export const symbols: symbol;
	export const Symbols: symbol;
	export const $symbols: symbol;

	export const getter: symbol;
	export const Getter: symbol;
	export const $getter: symbol;

	export const scope: symbol;
	export const Scope: symbol;
	export const $scope: symbol;

	export const namePrefix: symbol;
	export const NamePrefix: symbol;
	export const $namePrefix: symbol;
}

declare module "phased-middleware/name.js" {
	export { $namePrefix } from "phased-middleware/symbol.js";

	export interface Namer {
		(thing?: Record<PropertyKey, unknown>): string;
		prefixes: string;
		extend(...more: string[]): Namer;
	}

	export function namerFactory(...prefixes: string[]): Namer;
	export const defaultName: Namer;
	export const pluginName: Namer;
	export default namerFactory;
}

declare module "phased-middleware/cursor.js" {
	import type { PhasedMiddleware, Plugin } from "phased-middleware";

	export interface MiddlewareEntry<TCursor = Cursor<any>> {
		handler(cursor: TCursor): unknown;
		plugin: Plugin;
		pipeline?: PropertyKey;
		phase?: string;
		i: number;
	}

	export interface CursorOptions<TMiddleware extends PhasedMiddleware = PhasedMiddleware> {
		phasedMiddleware: TMiddleware;
		pipelineName: PropertyKey;
		state?: unknown;
		inputs: unknown[];
		output?: unknown;
		symbols: PropertyKey[];
	}

	export interface CursorGetOptions {
		defaultFn?: (this: Cursor, prop: PropertyKey, opts: { scope?: string }) => unknown;
		def?: unknown;
		scope?: string;
		set?: unknown;
	}

	export class Cursor<
		TMiddleware extends PhasedMiddleware = PhasedMiddleware,
	> implements IterableIterator<Cursor<TMiddleware>> {
		inputs: unknown[];
		state: unknown;
		output: unknown;
		symbols: PropertyKey[];
		phasedMiddleware: TMiddleware;
		pipelineName: PropertyKey;
		position: number;
		middleware: MiddlewareEntry<this> | null;
		done: boolean;
		value: this;
		constructor(opts: CursorOptions<TMiddleware>);
		setOutput(output: unknown): unknown;
		next(): IteratorResult<this, this>;
		get cursor(): this;
		get getter(): this["get"];
		get handler(): MiddlewareEntry<this>["handler"];
		get i(): number;
		get plugin(): Plugin;
		get pluginData(): unknown;
		set pluginData(value: unknown);
		get phase(): string | undefined;
		get phasedRun(): MiddlewareEntry<this>[];
		get symbol(): PropertyKey;
		[Symbol.iterator](): this;
		get(prop: PropertyKey, opts?: CursorGetOptions): unknown;
		[key: PropertyKey]: unknown;
	}

	export default Cursor;
}

declare module "phased-middleware" {
	import type { Cursor, CursorOptions } from "phased-middleware/cursor.js";
	import type { $phases } from "phased-middleware/symbol.js";

	export interface PhaseSpec {
		pipeline: PropertyKey;
		phase: string;
	}

	export type PluginHandler<TCursor = Cursor<any>> = ((cursor: TCursor) => unknown) & {
		phase?: PhaseSpec | PhaseSpec[];
		phases?: PhaseSpec | PhaseSpec[];
		[$phases]?: PhaseSpec | PhaseSpec[];
	};

	export interface Plugin {
		name?: string;
		phases?: Record<PropertyKey, Record<string, PluginHandler | PluginHandler[]>>;
		[key: PropertyKey]: unknown;
	}

	export type CursorConstructor<TMiddleware extends PhasedMiddleware = PhasedMiddleware> = new (
		opts: CursorOptions<TMiddleware>,
	) => Cursor<TMiddleware>;

	export interface PhasedMiddlewareOptions {
		alias?: Record<PropertyKey, PropertyKey> | false;
		cursor?: CursorConstructor<any> | false;
		extra?: Record<PropertyKey, PropertyDescriptor>;
		name?: string;
		pipelines?: Record<PropertyKey, readonly string[]> | false;
		plugins?: readonly Plugin[];
		[key: symbol]: unknown;
	}

	export class PhasedMiddleware {
		constructor(opts?: PhasedMiddlewareOptions);
		get alias(): Record<PropertyKey, PropertyKey> | undefined;
		get cursor(): CursorConstructor<any> | undefined;
		get name(): string;
		get pipelines(): Record<PropertyKey, readonly string[]> | undefined;
		get plugins(): Plugin[];
		get symbols(): PropertyKey[];
		plugin(i: number): Plugin | undefined;
		pluginIndex(plugin: Plugin): number;
		pluginSymbol(plugin: Plugin): PropertyKey | undefined;
		pluginData(plugin: Plugin): unknown;
		symbol(i: number): PropertyKey | undefined;
		install(...plugins: Plugin[]): this;
		pipeline(
			pipelineName: PropertyKey,
			state?: unknown,
			symbols?: PropertyKey[],
			...inputs: unknown[]
		): Generator<Cursor<this>, void, unknown>;
		exec(
			pipelineName: PropertyKey,
			state?: unknown,
			symbols?: PropertyKey[],
			...inputs: unknown[]
		): unknown;
		[key: PropertyKey]: unknown;
	}

	export default PhasedMiddleware;
}

declare module "caminus/serialize.js" {
	export interface SerializeOptions {
		writeOptions?: {
			encoding?: BufferEncoding;
			mode?: number;
		};
		dirMode?: number;
		getDir?: (dir: string, mode?: number) => Promise<string[] | undefined>;
		writePrimitive?: (
			path: string,
			val: unknown,
			opts?: { encoding?: BufferEncoding; mode?: number },
		) => Promise<unknown>;
		recordType?: (dir: string, val: unknown, opts: SerializeOptions) => Promise<unknown>;
		rmdir?: (dir: string) => Promise<unknown>;
		serialize?: (dir: string, val: unknown, opts?: SerializeOptions) => Promise<unknown>;
	}

	export function serialize(dir: string, val: unknown, opts?: SerializeOptions): Promise<unknown>;
	export default serialize;
}

declare module "deferrant" {
	export function Noop(): void;

	export interface DeferrantOptions<T = void> {
		baseClass?: new (opts?: DeferrantOptions<T>) => Deferrant<T>;
		resolver?: (
			resolve: (value: T | PromiseLike<T>) => void,
			reject: (reason?: unknown) => void,
		) => void;
		signal?: AbortSignal;
		signalMap?: unknown;
	}

	export class Deferrant<T = void> extends Promise<T> {
		data?: unknown;
		fulfilled?: "resolved" | "rejected";
		readonly promise: this;
		static create<T = void>(opts?: DeferrantOptions<T>): Deferrant<T>;
		static deferrantize<O extends object>(o: O): O;
		constructor(opts?: DeferrantOptions<T>);
		resolve(val?: T): this | undefined;
		reject(err?: unknown): this | undefined;
		addSignal(signal: AbortSignal): this | undefined;
	}

	export function create<T = void>(opts?: DeferrantOptions<T>): Deferrant<T>;
	export { create as deferrant };
	export function deferrantize<O extends object>(o: O, resolve?: unknown, reject?: unknown): O;
	export const Resolve: symbol;
	export const Reject: symbol;
	export default create;
}
