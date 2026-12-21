import { describe, expect, test } from "bun:test";

import { Effect, Exit, Fiber } from "effect";
import { TestClock } from "effect/testing";

import {
	NetworkError,
	Unauthorized,
	getTaskResilient,
	makeFlakyClient,
	makeJobEndpoint,
	pollAtMostThrice,
	pollUntilDone,
	retryThrice,
	backoff,
} from "./challenge.ts";

/**
 * Fork `program`, move the TestClock far ahead (so every scheduled delay fires)
 * and wait for the result. No real time passes.
 */
const runWithClock = <A, E>(program: Effect.Effect<A, E>) =>
	Effect.runPromise(
		Effect.provide(
			Effect.gen(function* () {
				const fiber = yield* Effect.forkChild(Effect.exit(program));
				yield* TestClock.adjust("1 minute");
				return yield* Fiber.join(fiber);
			}),
			TestClock.layer(),
		),
	);

describe("14 — Schedule", () => {
	test("1. retryThrice succeeds when the 4th run works", async () => {
		const client = makeFlakyClient(3);
		const exit = await runWithClock(retryThrice(client.getTask));
		expect(Exit.isSuccess(exit)).toBe(true);
		expect(client.attempts).toHaveLength(4);
	});

	test("1. retryThrice gives up after 4 runs and keeps the last error", async () => {
		const client = makeFlakyClient(10);
		const exit = await runWithClock(retryThrice(client.getTask));
		expect(client.attempts).toHaveLength(4);
		expect(exit).toStrictEqual(Exit.fail(new NetworkError({ attempt: 4 })));
	});

	test("2. backoff is exponential from 100ms and stops after 4 recurrences", async () => {
		const client = makeFlakyClient(100);
		await runWithClock(Effect.retry(client.getTask, { schedule: backoff }));
		expect(client.attempts).toEqual([0, 100, 300, 700, 1500]);
	});

	test("3. getTaskResilient retries with exponential backoff, then succeeds", async () => {
		const client = makeFlakyClient(2);
		const exit = await runWithClock(getTaskResilient(client.getTask));
		expect(Exit.isSuccess(exit)).toBe(true);
		expect(client.attempts).toEqual([0, 100, 300]);
	});

	test("3. getTaskResilient gives up after 5 tries", async () => {
		const client = makeFlakyClient(100);
		const exit = await runWithClock(getTaskResilient(client.getTask));
		expect(client.attempts).toEqual([0, 100, 300, 700, 1500]);
		expect(exit).toStrictEqual(Exit.fail(new NetworkError({ attempt: 5 })));
	});

	test("3. getTaskResilient does not retry Unauthorized", async () => {
		const client = makeFlakyClient(100, () => new Unauthorized({ reason: "bad token" }));
		const exit = await runWithClock(getTaskResilient(client.getTask));
		expect(client.attempts).toEqual([0]);
		expect(exit).toStrictEqual(Exit.fail(new Unauthorized({ reason: "bad token" })));
	});

	test("4. pollUntilDone polls once a second until done", async () => {
		const job = makeJobEndpoint(4);
		const exit = await runWithClock(pollUntilDone(job.status));
		expect(exit).toStrictEqual(Exit.succeed("done"));
		expect(job.polls).toEqual([0, 1000, 2000, 3000]);
	});

	test("4. pollUntilDone polls only once if the job is already done", async () => {
		const job = makeJobEndpoint(1);
		await runWithClock(pollUntilDone(job.status));
		expect(job.polls).toEqual([0]);
	});

	test("5. pollAtMostThrice stops early when done", async () => {
		const job = makeJobEndpoint(2);
		const exit = await runWithClock(pollAtMostThrice(job.status));
		expect(exit).toStrictEqual(Exit.succeed("done"));
		expect(job.polls).toHaveLength(2);
	});

	test("5. pollAtMostThrice gives up after 3 polls and returns the last status", async () => {
		const job = makeJobEndpoint(10);
		const exit = await runWithClock(pollAtMostThrice(job.status));
		expect(exit).toStrictEqual(Exit.succeed("pending"));
		expect(job.polls).toHaveLength(3);
	});
});
