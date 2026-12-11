import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { defaultPlugins } from "../src/defaults.js";
import aggro from "../src/plugin/aggro.js";
import ManagerSingleton from "../src/plugin/fs/manager.js";
import writeFs from "../src/plugin/write-fs.js";
import prox from "../src/prox.js";

describe("write-fs plugin", () => {
	let testOutputDirectory: string;

	beforeEach(async () => {
		testOutputDirectory = await mkdtemp(join(tmpdir(), "prox-write-fs-"));
	});

	afterEach(async () => {
		await ManagerSingleton.awaitEmpty();
		await rm(testOutputDirectory, { recursive: true, force: true });
	});

	it("writes object field to filesystem", async () => {
		const plugins = [...defaultPlugins, aggro, writeFs];
		const output = prox<{ n?: number }>({}, { plugins });
		const writeFsSymbol = output._prox.symbol(plugins.length - 1)!;
		// set path
		output._prox[writeFsSymbol] = { path: testOutputDirectory };

		// write our value, queueing fs work
		output.n = 2;
		expect(output.n).toBe(2);

		// wait for manager work queue to drain
		await ManagerSingleton.awaitEmpty();

		// read file results
		const file = await readFile(join(testOutputDirectory, "n"), "utf8");
		expect(file).toBe("2");
	});

	it("writes deep objects to filesystem", async () => {
		const plugins = [...defaultPlugins, aggro, writeFs];
		const output = prox<{
			payload?: {
				alpha: { status: string };
				omega: { status: string };
				gamma?: { status: string };
			};
		}>({}, { plugins });
		const writeFsSymbol = output._prox.symbol(plugins.length - 1)!;
		// set path
		output._prox[writeFsSymbol] = { path: testOutputDirectory };

		// write our value, queueing fs work
		output.payload = { alpha: { status: "begin" }, omega: { status: "end" } };
		output.payload.gamma = { status: "middle" };

		// wait for manager work queue to drain
		await ManagerSingleton.awaitEmpty();

		// read file results
		const files = await Promise.all([
			readFile(join(testOutputDirectory, "payload", "alpha", "status"), "utf8"),
			readFile(join(testOutputDirectory, "payload", "omega", "status"), "utf8"),
			readFile(join(testOutputDirectory, "payload", "gamma", "status"), "utf8"),
		]);
		expect(files[0]).toBe("begin");
		expect(files[1]).toBe("end");
		expect(files[2]).toBe("middle");
	});
});
