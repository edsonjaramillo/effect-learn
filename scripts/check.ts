/**
 * Check a single lesson: tests + typecheck (filtered) + lint.
 *
 *   bun run check 05              # check your challenge
 *   bun run check 05 --solution   # check the reference solution (swaps files in, restores after)
 */
import { copyFileSync, existsSync, readdirSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";

const [num, flag] = process.argv.slice(2);
if (num === undefined) {
	console.error("usage: bun run check <lesson-number> [--solution]");
	process.exit(2);
}

const root = join(import.meta.dir, "..");
const lessonsDir = join(root, "src/lessons");
const name = readdirSync(lessonsDir).find((d) => d.startsWith(num.padStart(2, "0") + "-"));
if (name === undefined) {
	console.error(`No lesson ${num}`);
	process.exit(2);
}
const dir = join(lessonsDir, name);
const rel = `src/lessons/${name}`;

const run = (cmd: ReadonlyArray<string>) =>
	Bun.spawnSync([...cmd], { cwd: root, stdout: "pipe", stderr: "pipe" });

const swapped: Array<string> = [];
const added: Array<string> = [];
if (flag === "--solution") {
	const solDir = join(root, "solutions", name);
	for (const file of readdirSync(solDir)) {
		const target = join(dir, file);
		if (existsSync(target)) {
			renameSync(target, target + ".bak");
			swapped.push(target);
		} else {
			added.push(target);
		}
		copyFileSync(join(solDir, file), target);
	}
}

let ok = true;
try {
	const usesVitest = readdirSync(dir).some((f) => f.endsWith(".vitest.ts"));
	console.log(`\n▶ tests (${usesVitest ? "vitest" : "bun test"}) — ${rel}`);
	const t = usesVitest ? run(["bunx", "vitest", "run", rel]) : run(["bun", "test", rel]);
	process.stdout.write(t.stdout.toString() + t.stderr.toString());
	ok &&= t.exitCode === 0;

	console.log(`\n▶ typecheck — ${rel}`);
	const tc = run(["bunx", "tsrs", "--noEmit"]);
	const tcErrors = (tc.stdout.toString() + tc.stderr.toString())
		.split("\n")
		.filter((l) => l.includes(rel));
	console.log(tcErrors.length === 0 ? "✓ no type errors" : tcErrors.join("\n"));
	ok &&= tcErrors.length === 0;

	console.log(`\n▶ lint — ${rel}`);
	const l = run(["bunx", "oxlint", rel]);
	process.stdout.write(l.stdout.toString() + l.stderr.toString());
	ok &&= l.exitCode === 0;
} finally {
	for (const target of swapped) renameSync(target + ".bak", target);
	for (const target of added) unlinkSync(target);
}

console.log(ok ? "\n✅ lesson passes" : "\n❌ not yet");
process.exit(ok ? 0 : 1);
