import type { Context, MiddlewareHandler } from "hono";

/**
 * Token-based auth. The CLI generates a random token and passes it to the
 * client via the URL query param. All API requests must include it.
 */
export function tokenAuth(token: string): MiddlewareHandler {
  return async (c: Context, next) => {
    if (c.req.path === "/" || c.req.path.startsWith("/ws")) {
      // The HTML page and WebSocket handle their own token via query param.
      return next();
    }
    const provided = c.req.query("token") ?? c.req.header("X-Editor-Token");
    if (provided !== token) {
      return c.json({ error: "unauthorized" }, 401);
    }
    return next();
  };
}
