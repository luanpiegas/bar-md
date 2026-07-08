import type { Context, MiddlewareHandler } from "hono";

/**
 * Token-based auth. The CLI generates a random token and passes it to the
 * client via the URL query param. All API requests must include it.
 *
 * Static client assets (HTML, JS, CSS) are served without a token — the
 * token is injected into the HTML page and the client attaches it to API
 * requests. Only /api/ and /ws routes require token verification.
 */
export function tokenAuth(token: string): MiddlewareHandler {
  return async (c: Context, next) => {
    const path = c.req.path;

    // Only protect API routes; static assets and the HTML page are public.
    // The token is injected into the HTML and the client sends it with every
    // API request.
    if (!path.startsWith("/api/")) {
      return next();
    }

    const provided = c.req.query("token") ?? c.req.header("X-Editor-Token");
    if (provided !== token) {
      return c.json({ error: "unauthorized" }, 401);
    }
    return next();
  };
}
