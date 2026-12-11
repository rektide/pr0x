import type { Prox } from "../prox.js";

export interface AggroDataOptions {
	key: PropertyKey;
	parent: Prox<any>;
	parentSymbol: PropertyKey;
}

export class AggroData implements Iterable<AggroData> {
	key: PropertyKey;
	parent: Prox<any>;
	parentSymbol: PropertyKey;

	constructor(opts: AggroDataOptions) {
		this.key = opts.key;
		this.parent = opts.parent;
		this.parentSymbol = opts.parentSymbol;
	}

	*[Symbol.iterator](): Generator<AggroData, void, unknown> {
		yield this;
		let next = this.parent?.[this.parentSymbol] as AggroData | undefined;
		while (next) {
			yield next;
			next = next.parent?.[next.parentSymbol] as AggroData | undefined;
		}
	}
}

export default AggroData;
