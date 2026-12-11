import { Deferrant } from "deferrant";
import namer from "phased-middleware/name.js";

const transactionNamer = namer("prox-txn-");

export class FinishTransaction<T = void> extends Deferrant<T> {}

export function Transaction(_name: string = transactionNamer()): FinishTransaction {
	return new FinishTransaction();
}
