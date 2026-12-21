import type { Option, Redacted as RedactedType } from "effect";
import { Config, ConfigProvider, Context, Effect, Layer, Redacted, Schema } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export interface TasklyConfig {
	readonly port: number;
	/** A secret: never print it. */
	readonly dbUrl: RedactedType.Redacted<string>;
	readonly maxTasks: number;
	readonly featureFlags: ReadonlyArray<string>;
}

/** An env-style source of values, e.g. `process.env` or a test fixture. */
export type Env = Record<string, string | undefined>;

// ---------------------------------------------------------------------------
// 1. Describe the configuration
// ---------------------------------------------------------------------------

// PORT          required, a valid TCP port (Config.Port)
// DB_URL        required, secret (Config.Redacted)
// MAX_TASKS     integer, defaults to 100
// FEATURE_FLAGS comma-separated list of strings, defaults to []
export const tasklyConfig: Config.Config<TasklyConfig> = Config.all({
	port: Config.Port("PORT"),
	dbUrl: Config.Redacted("DB_URL"),
	maxTasks: Config.Int("MAX_TASKS").pipe(Config.withDefault(100)),
	featureFlags: Config.Array(Schema.String, "FEATURE_FLAGS").pipe(Config.withDefault([])),
});

// ---------------------------------------------------------------------------
// 2. Optional and boolean values
// ---------------------------------------------------------------------------

// BETA, a boolean, false when missing.
export const betaEnabled: Config.Config<boolean> = Config.Boolean("BETA").pipe(
	Config.withDefault(false),
);

// ADMIN_EMAIL, a string that may be absent (Some / None).
export const adminEmail: Config.Config<Option.Option<string>> = Config.option(
	Config.String("ADMIN_EMAIL"),
);

// ---------------------------------------------------------------------------
// 3. Load from a provider
// ---------------------------------------------------------------------------

// Load `tasklyConfig` from an env-style record. (ConfigProvider.fromEnvRecord, then `.parse`)
export const loadFromEnv = (env: Env): Effect.Effect<TasklyConfig, Config.ConfigError> =>
	tasklyConfig.parse(ConfigProvider.fromEnvRecord(env));

// Same, but all names carry a prefix: TASKLY_PORT, TASKLY_DB_URL, … (ConfigProvider.nested)
export const loadPrefixed = (env: Env): Effect.Effect<TasklyConfig, Config.ConfigError> =>
	tasklyConfig.parse(ConfigProvider.fromEnvRecord(env).pipe(ConfigProvider.nested("TASKLY")));

// Load from a plain (possibly nested/typed) JS object, e.g. parsed JSON.
export const loadFromObject = (data: unknown): Effect.Effect<TasklyConfig, Config.ConfigError> =>
	tasklyConfig.parse(ConfigProvider.fromUnknown(data));

// ---------------------------------------------------------------------------
// 4. Secrets
// ---------------------------------------------------------------------------

// A log-safe summary: `port=<port> db=<redacted>` — interpolate the Redacted value itself.
export const summary = (config: TasklyConfig): string => `port=${config.port} db=${config.dbUrl}`;

// The host of the database URL (you must unwrap the secret to read it).
export const dbHost = (config: TasklyConfig): string => new URL(Redacted.value(config.dbUrl)).host;

// ---------------------------------------------------------------------------
// 5. Handling config errors
// ---------------------------------------------------------------------------

// Never fails: `loaded port <port>` on success, `invalid config: <error.message>` on failure.
export const describeLoad = (env: Env): Effect.Effect<string> =>
	Effect.match(loadFromEnv(env), {
		onFailure: (error) => `invalid config: ${error.message}`,
		onSuccess: (config) => `loaded port ${config.port}`,
	});

// ---------------------------------------------------------------------------
// 6. Config as a service
// ---------------------------------------------------------------------------

export class Settings extends Context.Service<Settings, TasklyConfig>()("taskly/Settings") {}

// A layer that builds Settings by running `tasklyConfig` (a Config is an Effect!).
// It reads from whatever ConfigProvider is in the context.
export const SettingsLive: Layer.Layer<Settings, Config.ConfigError> = Layer.effect(
	Settings,
	tasklyConfig,
);

// A test layer: SettingsLive reading from the given env record instead of the process
// environment (ConfigProvider.layer + Layer.provide).
export const SettingsFromEnv = (env: Env): Layer.Layer<Settings, Config.ConfigError> =>
	SettingsLive.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord(env))));

// True when `currentCount` is below `maxTasks`.
export const canCreateTask = (currentCount: number): Effect.Effect<boolean, never, Settings> =>
	Effect.gen(function* () {
		const settings = yield* Settings;
		return currentCount < settings.maxTasks;
	});

// ---------------------------------------------------------------------------
// 7. Type-level
// ---------------------------------------------------------------------------

export type TasklyConfigA = Config.Success<typeof tasklyConfig>;
export type SettingsLiveE = Layer.Error<typeof SettingsLive>;
export type SettingsLiveR = Layer.Services<typeof SettingsLive>;
