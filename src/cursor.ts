import { Cursor as PhasedMiddlewareCursor, type CursorOptions } from "phased-middleware/cursor.js";
import type { PhasedMiddleware } from "phased-middleware";

export type CursorClass<T extends PhasedMiddlewareCursor<any> = PhasedMiddlewareCursor<any>> = new (
	...args: any[]
) => T;

export interface ProxCursorExtension<TMiddleware extends PhasedMiddleware = PhasedMiddleware> {
	get prox(): TMiddleware;
	set prox(prox: TMiddleware);
}

export interface ExtendCursorOptions {
	name?: string;
}

export function extend<
	TBase extends CursorClass = typeof PhasedMiddlewareCursor,
	TMiddleware extends PhasedMiddleware = PhasedMiddleware,
>(
	klass: TBase = PhasedMiddlewareCursor as TBase,
	{ name }: ExtendCursorOptions = {},
): TBase & (new (opts: CursorOptions<TMiddleware>) => ProxCursorExtension<TMiddleware>) {
	const klassName = name || "Prox" + klass.name;
	const wrapper = {
		[klassName]: class extends klass {
			get prox(): TMiddleware {
				return this.phasedMiddleware as TMiddleware;
			}
			set prox(prox: TMiddleware) {
				this.phasedMiddleware = prox;
			}
		},
	};
	return wrapper[klassName] as TBase &
		(new (opts: CursorOptions<TMiddleware>) => ProxCursorExtension<TMiddleware>);
}

export const cursor = extend(PhasedMiddlewareCursor); // PMC's "name" is 'Cursor'
export const Cursor = cursor;
export const ProxCursor = cursor;
export default cursor;
