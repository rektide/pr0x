import Namer, { $namePrefix } from "phased-middleware/name.js";
import _reflect from "./util/reflect.js";

export type ReflectMethodName = keyof typeof Reflect;

export const phases: readonly string[] = ["run"];

export const names: ReflectMethodName[] = Object.getOwnPropertyNames(
	_reflect,
) as ReflectMethodName[];
export const pipelineNames: ReflectMethodName[] = names;
export const PipelineNames: ReflectMethodName[] = names;

const namer = Namer("prox", "pipeline");

export const symbols: string[] = names.map((name) => namer({ [$namePrefix]: name }));
export const pipelineSymbols: string[] = symbols;
export const PipelineSymbols: string[] = symbols;

// used to construct the phased middleware
export const phasedMiddlewarePipelines: Record<string, readonly string[]> = {};
export const PhasedMiddlewarePipelines: Record<string, readonly string[]> =
	phasedMiddlewarePipelines;

export type PipelineSymbolMap = Record<ReflectMethodName, string> & Record<string, string>;

export const symbol: PipelineSymbolMap = {} as PipelineSymbolMap;
export const pipelineSymbol: PipelineSymbolMap = symbol;
export const PipelineSymbol: PipelineSymbolMap = symbol;

export const alias: Record<ReflectMethodName, string> = {} as Record<ReflectMethodName, string>;
export const Alias: Record<ReflectMethodName, string> = alias;

// populate dicts
symbols.forEach(($symbol, i) => {
	// every pipeline has the same phases
	phasedMiddlewarePipelines[$symbol] = phases;

	// build dicts
	const name = names[i];
	if (name === undefined) {
		return;
	}
	// name -> symbol
	symbol[name] = $symbol;
	alias[name] = $symbol;
	// symbol -> name
	symbol[$symbol] = name;
});
