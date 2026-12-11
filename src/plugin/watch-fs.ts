import { readFile, stat, watch as fsWatch } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import type { Plugin } from "phased-middleware";
import type { Prox } from "../prox.js";
import { setWriteSuppress, writeSuppress } from "./write-fs.js";

export interface WatchFsEvent {
	eventType: string;
	filename: string;
	fullPath: string;
}

export type WatchFsSource = (rootPath: string, signal?: AbortSignal) => AsyncIterable<WatchFsEvent>;

export interface WatchFsOptions {
	/**
	 * Directory path to watch. Can also be supplied to `start()` / `watch()`.
	 */
	path?: string;
	/**
	 * Custom async iterable watcher source (defaults to `node:fs/promises` recursive `watch`).
	 */
	source?: WatchFsSource;
	/**
	 * Custom file reader/deserializer for changed files (defaults to UTF-8 string read).
	 */
	deserialize?: (fullPath: string) => Promise<unknown>;
	/**
	 * Optional callback invoked after each filesystem event is processed.
	 */
	onChange?: (event: WatchFsEvent) => void | Promise<void>;
	/**
	 * Optional error handler for non-abort filesystem errors during sync.
	 */
	onError?: (err: unknown, event?: WatchFsEvent) => void;
}

export async function* defaultWatchSource(
	rootPath: string,
	signal?: AbortSignal,
): AsyncGenerator<WatchFsEvent, void, unknown> {
	try {
		const watcher = fsWatch(rootPath, { recursive: true, signal });
		for await (const { eventType, filename } of watcher) {
			if (!filename) {
				continue;
			}
			yield {
				eventType,
				filename,
				fullPath: resolve(rootPath, filename),
			};
		}
	} catch (err) {
		if ((err as { name?: string })?.name === "AbortError") {
			return;
		}
		throw err;
	}
}

async function defaultDeserialize(fullPath: string): Promise<string> {
	return readFile(fullPath, "utf8");
}

function withWriteSuppressed(fn: () => void): void {
	const prev = writeSuppress;
	setWriteSuppress(true);
	try {
		fn();
	} finally {
		setWriteSuppress(prev);
	}
}

async function syncFileEventToObject(
	rootPath: string,
	event: WatchFsEvent,
	target: Record<PropertyKey, unknown>,
	deserialize: (fullPath: string) => Promise<unknown>,
): Promise<void> {
	const rel = relative(rootPath, event.fullPath);
	if (!rel || rel.startsWith("..")) {
		return;
	}
	const segments = rel.split(sep).filter(Boolean);
	if (segments.length === 0) {
		return;
	}
	const leaf = segments[segments.length - 1]!;
	const parents = segments.slice(0, -1);

	let fileStat;
	try {
		fileStat = await stat(event.fullPath);
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code === "ENOENT") {
			withWriteSuppressed(() => {
				let cursor: Record<PropertyKey, unknown> | undefined = target;
				for (const part of parents) {
					const next = cursor?.[part];
					if (next === null || typeof next !== "object") {
						return;
					}
					cursor = next as Record<PropertyKey, unknown>;
				}
				if (cursor) {
					delete cursor[leaf];
				}
			});
			return;
		}
		throw err;
	}

	if (fileStat.isDirectory()) {
		withWriteSuppressed(() => {
			let cursor: Record<PropertyKey, unknown> = target;
			for (const part of segments) {
				const next = cursor[part];
				if (next === null || typeof next !== "object") {
					cursor[part] = {};
				}
				cursor = cursor[part] as Record<PropertyKey, unknown>;
			}
		});
		return;
	}

	if (fileStat.isFile()) {
		const value = await deserialize(event.fullPath);
		withWriteSuppressed(() => {
			let cursor: Record<PropertyKey, unknown> = target;
			for (const part of parents) {
				const next = cursor[part];
				if (next === null || typeof next !== "object") {
					cursor[part] = {};
				}
				cursor = cursor[part] as Record<PropertyKey, unknown>;
			}
			cursor[leaf] = value;
		});
	}
}

/**
 * Filesystem watcher plugin counterpart to `WriteFs`.
 * Watches a directory tree and reflects file creates/updates/deletes onto a proxied object
 * while suppressing `WriteFs` write-back loops.
 */
export class WatchFs implements Plugin {
	name = "watch-fs";
	[key: PropertyKey]: unknown;

	readonly path?: string;
	private readonly source: WatchFsSource;
	private readonly deserialize: (fullPath: string) => Promise<unknown>;
	private readonly onChange?: (event: WatchFsEvent) => void | Promise<void>;
	private readonly onError?: (err: unknown, event?: WatchFsEvent) => void;
	private controller: AbortController | null = null;
	private activeRun: Promise<void> | null = null;

	constructor(opts: WatchFsOptions = {}) {
		this.path = opts.path;
		this.source = opts.source ?? defaultWatchSource;
		this.deserialize = opts.deserialize ?? defaultDeserialize;
		this.onChange = opts.onChange;
		this.onError = opts.onError;
	}

	async watch(rootPath: string | undefined = this.path, target?: object): Promise<void> {
		if (!rootPath) {
			throw new Error("WatchFs requires a root path to watch");
		}
		const resolvedRoot = resolve(rootPath);
		const controller = new AbortController();
		this.controller = controller;

		try {
			for await (const event of this.source(resolvedRoot, controller.signal)) {
				if (controller.signal.aborted) {
					break;
				}
				try {
					if (target) {
						await syncFileEventToObject(
							resolvedRoot,
							event,
							target as Record<PropertyKey, unknown>,
							this.deserialize,
						);
					}
					if (this.onChange) {
						await this.onChange(event);
					}
				} catch (err) {
					if (this.onError) {
						this.onError(err, event);
					} else {
						throw err;
					}
				}
			}
		} finally {
			if (this.controller === controller) {
				this.controller = null;
			}
		}
	}

	start(rootPath: string | undefined = this.path, target?: object): Promise<void> {
		const run = this.watch(rootPath, target);
		this.activeRun = run;
		return run;
	}

	async stop(): Promise<void> {
		this.controller?.abort();
		const run = this.activeRun;
		this.activeRun = null;
		if (run) {
			await run;
		}
	}

	install(prox: Prox<any>, rootPath: string | undefined = this.path): Promise<void> {
		return this.start(rootPath, prox.proxied ?? undefined);
	}

	uninstall(): Promise<void> {
		return this.stop();
	}
}

export function makeWatchFs(opts: WatchFsOptions = {}): WatchFs {
	return new WatchFs(opts);
}

export const watchFs = makeWatchFs;
export default WatchFs;
