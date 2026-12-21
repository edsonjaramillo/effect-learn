import { describe, expect, expectTypeOf, test } from "bun:test";

import type { Config } from "effect";
import { ConfigProvider, Effect, Option, Redacted } from "effect";

import type { SettingsLiveE, SettingsLiveR, TasklyConfig, TasklyConfigA } from "./challenge.ts";
import {
	adminEmail,
	betaEnabled,
	canCreateTask,
	dbHost,
	describeLoad,
	loadFromEnv,
	loadFromObject,
	loadPrefixed,
	Settings,
	SettingsFromEnv,
	summary,
	tasklyConfig,
} from "./challenge.ts";

const baseEnv = { PORT: "8080", DB_URL: "postgres://user:s3cret@db.internal:5432/taskly" };

const parse = <A>(config: Config.Config<A>, env: Record<string, string | undefined>) =>
	Effect.runSync(config.parse(ConfigProvider.fromEnvRecord(env)));

const configErrorTag = <A>(eff: Effect.Effect<A, Config.ConfigError>) =>
	Effect.runSync(Effect.flip(eff))._tag;

describe("11 — Config", () => {
	test("1. tasklyConfig: required values, defaults", () => {
		const config = Effect.runSync(loadFromEnv(baseEnv));
		expect(config.port).toBe(8080);
		expect(Redacted.value(config.dbUrl)).toBe(baseEnv.DB_URL);
		expect(config.maxTasks).toBe(100);
		expect(config.featureFlags).toStrictEqual([]);
	});

	test("1. tasklyConfig: overrides and comma-separated flags", () => {
		const config = Effect.runSync(
			loadFromEnv({ ...baseEnv, MAX_TASKS: "5", FEATURE_FLAGS: "beta,dark-mode" }),
		);
		expect(config.maxTasks).toBe(5);
		expect(config.featureFlags).toStrictEqual(["beta", "dark-mode"]);
	});

	test("1. tasklyConfig: validation (bad port, non-integer max)", () => {
		expect(configErrorTag(loadFromEnv({ ...baseEnv, PORT: "99999" }))).toBe("ConfigError");
		expect(configErrorTag(loadFromEnv({ ...baseEnv, PORT: "abc" }))).toBe("ConfigError");
		expect(configErrorTag(loadFromEnv({ ...baseEnv, MAX_TASKS: "1.5" }))).toBe("ConfigError");
	});

	test("1. tasklyConfig: missing required values fail", () => {
		expect(configErrorTag(loadFromEnv({ PORT: "80" }))).toBe("ConfigError");
		expect(configErrorTag(loadFromEnv({ DB_URL: "x" }))).toBe("ConfigError");
	});

	test("2. betaEnabled / adminEmail", () => {
		expect(parse(betaEnabled, {})).toBe(false);
		expect(parse(betaEnabled, { BETA: "true" })).toBe(true);
		expect(Option.isNone(parse(adminEmail, {}))).toBe(true);
		expect(parse(adminEmail, { ADMIN_EMAIL: "a@b.c" })).toStrictEqual(Option.some("a@b.c"));
	});

	test("3. loadPrefixed reads TASKLY_*", () => {
		const config = Effect.runSync(
			loadPrefixed({ TASKLY_PORT: "9000", TASKLY_DB_URL: "pg://h/db", TASKLY_MAX_TASKS: "7" }),
		);
		expect(config.port).toBe(9000);
		expect(config.maxTasks).toBe(7);
		expect(configErrorTag(loadPrefixed(baseEnv))).toBe("ConfigError");
	});

	test("3. loadFromObject reads a plain object (numbers and arrays work)", () => {
		const config = Effect.runSync(
			loadFromObject({ PORT: 3000, DB_URL: "pg://h/db", FEATURE_FLAGS: ["a", "b"] }),
		);
		expect(config.port).toBe(3000);
		expect(config.featureFlags).toStrictEqual(["a", "b"]);
	});

	test("4. summary never leaks the secret", () => {
		const config = Effect.runSync(loadFromEnv(baseEnv));
		expect(summary(config)).toBe("port=8080 db=<redacted>");
		expect(summary(config)).not.toContain("s3cret");
		expect(JSON.stringify(config)).not.toContain("s3cret");
	});

	test("4. dbHost unwraps the secret", () => {
		expect(dbHost(Effect.runSync(loadFromEnv(baseEnv)))).toBe("db.internal:5432");
	});

	test("5. describeLoad never fails", () => {
		expect(Effect.runSync(describeLoad(baseEnv))).toBe("loaded port 8080");
		const message = Effect.runSync(describeLoad({ DB_URL: "x", PORT: "nope" }));
		expect(message.startsWith("invalid config: ")).toBe(true);
		expect(message).toContain("PORT");
		expectTypeOf(describeLoad({})).toEqualTypeOf<Effect.Effect<string>>();
	});

	test("6. SettingsFromEnv provides Settings from the given env", () => {
		const program = canCreateTask(5).pipe(
			Effect.provide(SettingsFromEnv({ ...baseEnv, MAX_TASKS: "5" })),
		);
		expect(Effect.runSync(program)).toBe(false);
		const program2 = canCreateTask(4).pipe(
			Effect.provide(SettingsFromEnv({ ...baseEnv, MAX_TASKS: "5" })),
		);
		expect(Effect.runSync(program2)).toBe(true);
	});

	test("6. Settings layer fails with a ConfigError when the env is invalid", () => {
		const program = Settings.use((s) => Effect.succeed(s.port)).pipe(
			Effect.provide(SettingsFromEnv({})),
			Effect.flip,
		);
		expect(Effect.runSync(program)._tag).toBe("ConfigError");
	});

	test("7. type-level", () => {
		expectTypeOf<TasklyConfigA>().toEqualTypeOf<TasklyConfig>();
		expectTypeOf<SettingsLiveE>().toEqualTypeOf<Config.ConfigError>();
		expectTypeOf<SettingsLiveR>().toEqualTypeOf<never>();
		expectTypeOf(tasklyConfig).toEqualTypeOf<Config.Config<TasklyConfig>>();
	});
});
