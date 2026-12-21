import type { Redacted } from "effect";
import { Config, ConfigProvider, Context, Effect, Layer, Option } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export interface TasklyConfig {
	readonly port: number;
	/** A secret: never print it. */
	readonly dbUrl: Redacted.Redacted<string>;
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
export const tasklyConfig: Config.Config<TasklyConfig> = Config.fail(
	new ConfigProvider.SourceError({ message: "TODO" }),
);

// ---------------------------------------------------------------------------
// 2. Optional and boolean values
// ---------------------------------------------------------------------------

// BETA, a boolean, false when missing.
export const betaEnabled: Config.Config<boolean> = Config.succeed(false);

// ADMIN_EMAIL, a string that may be absent (Some / None).
export const adminEmail: Config.Config<Option.Option<string>> = Config.succeed(Option.none());

// ---------------------------------------------------------------------------
// 3. Load from a provider
// ---------------------------------------------------------------------------

// Load `tasklyConfig` from an env-style record. (ConfigProvider.fromEnvRecord, then `.parse`)
export const loadFromEnv = (_env: Env): Effect.Effect<TasklyConfig, Config.ConfigError> =>
	// TODO
	Effect.die("TODO");

// Same, but all names carry a prefix: TASKLY_PORT, TASKLY_DB_URL, … (ConfigProvider.nested)
export const loadPrefixed = (_env: Env): Effect.Effect<TasklyConfig, Config.ConfigError> =>
	// TODO
	Effect.die("TODO");

// Load from a plain (possibly nested/typed) JS object, e.g. parsed JSON.
export const loadFromObject = (_data: unknown): Effect.Effect<TasklyConfig, Config.ConfigError> =>
	// TODO: ConfigProvider.fromUnknown
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 4. Secrets
// ---------------------------------------------------------------------------

// A log-safe summary: `port=<port> db=<redacted>` — interpolate the Redacted value itself.
export const summary = (_config: TasklyConfig): string => {
	// TODO
	throw new Error("TODO");
};

// The host of the database URL (you must unwrap the secret to read it).
export const dbHost = (_config: TasklyConfig): string => {
	// TODO: Redacted.value
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 5. Handling config errors
// ---------------------------------------------------------------------------

// Never fails: `loaded port <port>` on success, `invalid config: <error.message>` on failure.
export const describeLoad = (_env: Env): Effect.Effect<string> =>
	// TODO: Effect.match
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 6. Config as a service
// ---------------------------------------------------------------------------

export class Settings extends Context.Service<Settings, TasklyConfig>()("taskly/Settings") {}

// A layer that builds Settings by running `tasklyConfig` (a Config is an Effect!).
// It reads from whatever ConfigProvider is in the context.
export const SettingsLive: Layer.Layer<Settings, Config.ConfigError> = Layer.effect(
	Settings,
	Effect.die("TODO"),
);

// A test layer: SettingsLive reading from the given env record instead of the process
// environment (ConfigProvider.layer + Layer.provide).
export const SettingsFromEnv = (_env: Env): Layer.Layer<Settings, Config.ConfigError> =>
	// TODO
	SettingsLive;

// True when `currentCount` is below `maxTasks`.
export const canCreateTask = (_currentCount: number): Effect.Effect<boolean, never, Settings> =>
	// TODO
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 7. Type-level
// ---------------------------------------------------------------------------

export type TasklyConfigA = "TODO";
export type SettingsLiveE = "TODO";
export type SettingsLiveR = "TODO";
