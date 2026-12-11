import { mkdir, mkdtemp, rm, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { defaultPlugins } from "../src/defaults.js";
import aggro from "../src/plugin/aggro.js";
import ManagerSingleton from "../src/plugin/fs/manager.js";
import { makeWatchFs, type WatchFsEvent } from "../src/plugin/watch-fs.js";
import writeFs from "../src/plugin/write-fs.js";
import prox from "../src/prox.js";

describe("watch-fs plugin", () => {
	let dir: string;

	beforeEach(async () => {
		dir = await mkdtemp(join(tmpdir(), "prox-watch-fs-"));
	});

	afterEach(async () => {
		await ManagerSingleton.awaitEmpty();
		await rm(dir, { recursive: true, force: true });
	});

	it("syncs file creates, updates, and deletes into a proxied object without triggering write-fs", async () => {
		const nestedDir = join(dir, "nested");
		const filePath = join(nestedDir, "greeting");
		await mkdir(nestedDir, { recursive: true });
		await writeFile(filePath, "hello", "utf8");

		const queuedTasks: number[] = [];
		const plugins = [...defaultPlugins, aggro, writeFs];
		const state = prox<{ nested?: { greeting?: string } }>({}, { plugins });
		const writeFsSym = state._prox.symbol(plugins.length - 1)!;
		state._prox[writeFsSym] = { path: dir };

		const origPush = ManagerSingleton.push.bind(ManagerSingleton);
		ManagerSingleton.push = (task) => {
			queuedTasks.push(1);
			return origPush(task);
		};

		try {
			const events: WatchFsEvent[] = [];
			const watcher = makeWatchFs({
				async *source(root) {
					yield {
						eventType: "rename",
						filename: "nested/greeting",
						fullPath: join(root, "nested/greeting"),
					};
					await writeFile(filePath, "world", "utf8");
					yield {
						eventType: "change",
						filename: "nested/greeting",
						fullPath: join(root, "nested/greeting"),
					};
					await unlink(filePath);
					yield {
						eventType: "rename",
						filename: "nested/greeting",
						fullPath: join(root, "nested/greeting"),
					};
				},
				onChange(ev) {
					events.push(ev);
				},
			});

			await watcher.watch(dir, state);

			expect(events).toHaveLength(3);
			expect(state.nested).toEqual({});
			expect("greeting" in state.nested!).toBe(false);
			// write-fs was suppressed during watch-fs updates
			expect(queuedTasks).toHaveLength(0);
		} finally {
			ManagerSingleton.push = origPush;
		}
	});

	it("watches a real directory with node:fs/promises and stops cleanly", async () => {
		const state = prox<{ live?: string }>({});
		let resolveSeen!: () => void;
		const seen = new Promise<void>((res) => {
			resolveSeen = res;
		});

		const watcher = makeWatchFs({
			path: dir,
			onChange(ev) {
				if (ev.filename === "live" && state.live === "updated") {
					resolveSeen();
				}
			},
		});

		const run = watcher.start(dir, state);
		// Give fs.watch a tick to attach before writing
		await new Promise((r) => setTimeout(r, 50));
		await writeFile(join(dir, "live"), "updated", "utf8");

		await seen;
		expect(state.live).toBe("updated");

		await watcher.stop();
		await run;
	});
});
