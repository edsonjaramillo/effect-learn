import { BunHttpServer } from "@effect/platform-bun";
import { Layer } from "effect";
import { HttpRouter, HttpServer } from "effect/http";

// ===========================================================================
// server.ts: wiring (TODO 7)
// ===========================================================================

// ---------------------------------------------------------------------------
// 7. ApiLive: the API, implemented and ready to be mounted on a router
// ---------------------------------------------------------------------------
// `HttpApiBuilder.layer(TasklyApi)` registers the routes; it needs the group
// implementation (`TasksLive`), which needs a `TaskRepo` (`TaskRepoMemory`).
// Satisfy both with `Layer.provide`.

// TODO: HttpApiBuilder.layer(TasklyApi).pipe(Layer.provide(...), Layer.provide(...))
// (Replace the whole placeholder below; `Layer.empty` only keeps the skeleton compiling.)
export const ApiLive = Layer.empty;

// ---------------------------------------------------------------------------
// Serving (given)
// ---------------------------------------------------------------------------

/** Mounts `ApiLive` on a router and serves it. Still needs *some* `HttpServer`. */
export const ServerLive = HttpRouter.serve(ApiLive);

/** Production: serve on a Bun server listening on `port` (see main.ts). */
export const BunServerLive = (port: number) =>
	ServerLive.pipe(Layer.provide(BunHttpServer.layer({ port })));

/**
 * Tests: no socket at all, just `Request => Promise<Response>`.
 * Call `dispose()` when done.
 */
export const makeWebHandler = () =>
	HttpRouter.toWebHandler(ApiLive.pipe(Layer.provide(HttpServer.layerServices)), {
		disableLogger: true,
	});
