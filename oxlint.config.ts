import cloudflare from "@cloudflare/oxlint-config";
import { strict, style } from "@effect/tsgo/oxlint-presets";
import { defineConfig } from "oxlint";

export default defineConfig({
	// Later entries win: Effect rules override the Cloudflare preset. `style` adds
	// style-only rules (e.g. new-schema-class) at `warn`; it goes before `strict`
	// so shared rules stay at `error`. `recommended` is omitted: `strict` has the
	// same rules at equal or higher severity.
	extends: [cloudflare, style, strict],
	options: { typeAware: true, typeCheck: true },
	env: cloudflare.env,
	ignorePatterns: [...cloudflare.ignorePatterns, "solutions/**", "scripts/**"],
	rules: {
		// Many Effect v4 modules (http-api, crypto, jose, sql-pg, platform-bun) are
		// still marked unstable; using them is intentional.
		"effecttsgo/unstable-api-usage": "off",
	},
});
