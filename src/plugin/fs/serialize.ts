import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { sep } from "node:path";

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
	recordType?: (dir: string, val: unknown, opts: ResolvedSerializeOptions) => Promise<unknown>;
	rmdir?: (dir: string) => Promise<unknown>;
	serialize?: (dir: string, val: unknown, opts?: SerializeOptions) => Promise<unknown>;
}

export interface ResolvedSerializeOptions {
	writeOptions: {
		encoding?: BufferEncoding;
		mode?: number;
	};
	dirMode: number;
	getDir: (dir: string, mode?: number) => Promise<string[] | undefined>;
	writePrimitive: (
		path: string,
		val: unknown,
		opts?: { encoding?: BufferEncoding; mode?: number },
	) => Promise<unknown>;
	recordType: (dir: string, val: unknown, opts: ResolvedSerializeOptions) => Promise<unknown>;
	rmdir: (dir: string) => Promise<unknown>;
	serialize: (dir: string, val: unknown, opts?: SerializeOptions) => Promise<unknown>;
}

async function defaultGetDir(dir: string, mode?: number): Promise<string[] | undefined> {
	try {
		await mkdir(dir, { mode });
		return undefined;
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code === "EEXIST") {
			return readdir(dir);
		}
		throw err;
	}
}

async function defaultWritePrimitive(
	path: string,
	val: unknown,
	opts?: { encoding?: BufferEncoding; mode?: number },
): Promise<void> {
	await writeFile(path, String(val), opts);
}

async function defaultRecordType(
	path: string,
	val: unknown,
	opts: ResolvedSerializeOptions,
): Promise<unknown> {
	if (Array.isArray(val)) {
		return opts.writePrimitive(`${path}${sep}@type`, "@collection", opts.writeOptions);
	}
	return undefined;
}

async function defaultRmdir(dir: string): Promise<void> {
	await rm(dir, { recursive: true, force: true });
}

export const defaultSerializeOptions: Readonly<ResolvedSerializeOptions> =
	Object.freeze<ResolvedSerializeOptions>({
		writeOptions: {
			encoding: "utf8",
			mode: 0o640,
		},
		dirMode: 0o750,
		getDir: defaultGetDir,
		writePrimitive: defaultWritePrimitive,
		recordType: defaultRecordType,
		rmdir: defaultRmdir,
		serialize,
	});

/**
 * Serialize a JavaScript value into a directory/file structure (modern ESM equivalent of caminus/serialize).
 */
export async function serialize(
	dir: string,
	val: unknown,
	opts?: SerializeOptions,
): Promise<unknown> {
	const resolved: ResolvedSerializeOptions = opts
		? { ...defaultSerializeOptions, ...opts }
		: defaultSerializeOptions;

	if (val === null || typeof val !== "object") {
		return resolved.writePrimitive(dir, val, resolved.writeOptions);
	}

	const entries = Object.entries(val as Record<string, unknown>);
	const existingFiles = await resolved.getDir(dir, resolved.dirMode);
	const baseDir = dir.endsWith(sep) ? dir : dir + sep;

	const allDone: Promise<unknown>[] = entries.map(([prop, childVal]) =>
		resolved.serialize(baseDir + prop, childVal, resolved),
	);

	allDone.push(resolved.recordType(baseDir, val, resolved));

	if (existingFiles) {
		const entryKeys = new Set(entries.map(([key]) => key));
		for (const file of existingFiles) {
			if (!entryKeys.has(file)) {
				allDone.push(resolved.rmdir(baseDir + file));
			}
		}
	}

	return Promise.all(allDone);
}

export default serialize;
