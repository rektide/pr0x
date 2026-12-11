import Deferrant, { type Deferrant as DeferrantInstance } from "deferrant";

export type ManagerTask = () => unknown;

function isPromiseLike(val: unknown): val is PromiseLike<unknown> {
	return (
		val !== null &&
		(typeof val === "object" || typeof val === "function") &&
		typeof (val as PromiseLike<unknown>).then === "function"
	);
}

export class Manager {
	empty: DeferrantInstance<this> | null;
	current: PromiseLike<unknown> | null;
	queue: ManagerTask[];

	constructor() {
		this.empty = null;
		this.current = null; // promise for in progress
		this.queue = []; // queue of things to run
	}

	awaitEmpty(): Promise<this> {
		if (!this.queue.length && !this.current) {
			return Promise.resolve(this);
		}
		if (!this.empty) {
			this.empty = Deferrant<this>();
		}
		return this.empty;
	}

	push(o?: ManagerTask): void {
		if (!o) {
			return;
		}
		if (this.current === null && this.queue.length === 0) {
			// nothing in progress, launch now
			this.dispatch(o);
			return;
		}
		// queue work
		this.queue.push(o);
	}

	dispatch(o: ManagerTask | undefined = this.queue.shift()): void {
		if (!o) {
			// signal to anyone on awaitEmpty
			if (this.empty) {
				void this.empty.resolve(this);
				this.empty = null;
			}
			// terminate
			return;
		}
		const val = o();
		if (isPromiseLike(val)) {
			// remember current in-progress task
			this.current = val;
			// complete async work then go again
			val.then(this.finish, this.finish);
		} else {
			// sync work complete, go again
			this.dispatch();
		}
	}

	finish = (): void => {
		// this promise just wrapped
		this.current = null;
		// run next
		this.dispatch();
	};
}

export const singleton = new Manager();
export const managerSingleton = singleton;
export const ManagerSingleton = singleton;
export default singleton;
