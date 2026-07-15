import { describe, it, expect } from "bun:test";
import { Hono } from "hono";
import { tokenAuth } from "../server/auth.js";

function createTestApp(token: string) {
  const app = new Hono();
  app.use("*", tokenAuth(token));
  app.get("/api/test", (c) => c.json({ ok: true }));
  app.get("/public", (c) => c.text("public"));
  return app;
}

describe("tokenAuth", () => {
  it("allows requests with valid token query param", async () => {
    const app = createTestApp("secret123");
    const res = await app.request("/api/test?token=secret123");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("allows requests with valid token header", async () => {
    const app = createTestApp("secret123");
    const res = await app.request("/api/test", {
      headers: { "X-Editor-Token": "secret123" },
    });
    expect(res.status).toBe(200);
  });

  it("rejects requests with wrong token", async () => {
    const app = createTestApp("secret123");
    const res = await app.request("/api/test?token=wrong");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("rejects requests without token", async () => {
    const app = createTestApp("secret123");
    const res = await app.request("/api/test");
    expect(res.status).toBe(401);
  });

  it("allows public non-API routes without token", async () => {
    const app = createTestApp("secret123");
    const res = await app.request("/public");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("public");
  });

  it("allows root path without token", async () => {
    const app = createTestApp("secret123");
    app.get("/", (c) => c.text("index"));
    const res = await app.request("/");
    expect(res.status).toBe(200);
  });

  it("allows static assets without token", async () => {
    const app = createTestApp("secret123");
    app.get("/assets/app.js", (c) => c.text("js"));
    const res = await app.request("/assets/app.js");
    expect(res.status).toBe(200);
  });
});
