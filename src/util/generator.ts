export function forEach<T>(iterable: Iterable<T>, fn: (item: T) => void): void {
	for (const o of iterable) {
		fn(o);
	}
}

export function* map<T, U>(iterable: Iterable<T>, fn: (item: T) => U): Generator<U, void, unknown> {
	for (const o of iterable) {
		yield fn(o);
	}
}
