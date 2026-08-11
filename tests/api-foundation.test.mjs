import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const { createApiClient } = await import("../lib/api/client.ts");
const { getApiConfig } = await import("../lib/api/config.ts");
const { toOutboundLocale, isApiLocale } = await import("../lib/api/locale.ts");
const { parseApiResponse } = await import("../lib/api/response.ts");
const { createMemoryTokenStore } = await import("../lib/api/session.ts");

function envelope({ success = true, data = null, code = null, traceId = "trace-1" } = {}) {
  return {
    success,
    data,
    error: success ? null : { code, message: "Server message intentionally omitted from app failure state." },
    timestamp: "2026-08-11T00:00:00.000Z",
    traceId,
  };
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const tokenResponse = {
  accessToken: "fresh-access-token",
  refreshToken: "fresh-refresh-token",
  expiresAt: "2026-08-11T01:00:00.000Z",
  userId: "00000000-0000-4000-8000-000000000001",
  schoolVerified: true,
};

test("maps contract failure statuses into stable UI states without retaining server messages", () => {
  for (const [status, kind] of [
    [401, "AUTHENTICATION_REQUIRED"],
    [403, "VERIFICATION_REQUIRED"],
    [409, "CONFLICT"],
    [410, "GONE"],
    [422, "VALIDATION"],
  ]) {
    const result = parseApiResponse(status, envelope({ success: false, code: `STATUS_${status}` }));
    assert.equal(result.ok, false);
    assert.equal(result.error.kind, kind);
    assert.equal("message" in result.error, false);
  }
});

test("normalizes the legacy Chinese locale only when building an API request", () => {
  assert.equal(toOutboundLocale("zh"), "zh-Hans");
  assert.equal(toOutboundLocale("zh-Hans"), "zh-Hans");
  assert.equal(isApiLocale("zh"), false);
  assert.equal(isApiLocale("zh-Hans"), true);
});

test("requires a public API base URL in real mode and rejects credential-bearing URLs", () => {
  assert.deepEqual(getApiConfig({ NEXT_PUBLIC_API_MODE: "demo" }), { mode: "demo", baseUrl: null });
  assert.throws(() => getApiConfig({ NEXT_PUBLIC_API_MODE: "real" }), /API_BASE_URL/);
  assert.throws(
    () => getApiConfig({ NEXT_PUBLIC_API_MODE: "real", NEXT_PUBLIC_API_BASE_URL: "https://user:pass@example.test" }),
    /credentials/,
  );
});

test("adds bearer auth, rotates the in-memory token pair, and retries a GET once", async () => {
  const store = createMemoryTokenStore();
  store.replace({ ...tokenResponse, accessToken: "expired-access-token", refreshToken: "original-refresh-token" });
  const calls = [];
  const client = createApiClient(
    { mode: "real", baseUrl: "https://api.example.test" },
    store,
    async (url, init) => {
      calls.push({ url: String(url), method: init?.method, headers: new Headers(init?.headers) });
      if (calls.length === 1) return jsonResponse(401, envelope({ success: false, code: "TOKEN_EXPIRED" }));
      if (calls.length === 2) return jsonResponse(200, tokenResponse);
      return jsonResponse(200, envelope({ data: { ready: true } }));
    },
  );

  const result = await client.request({ path: "/api/v1/me/home" });
  assert.deepEqual(result, { ok: true, data: { ready: true }, traceId: "trace-1" });
  assert.equal(calls.length, 3);
  assert.equal(calls[0].headers.get("Authorization"), "Bearer expired-access-token");
  assert.equal(calls[1].url, "https://api.example.test/api/v1/auth/refresh");
  assert.equal(calls[1].headers.has("Authorization"), false);
  assert.equal(calls[2].headers.get("Authorization"), "Bearer fresh-access-token");
  assert.equal(store.get()?.refreshToken, "fresh-refresh-token");
});

test("does not replay a non-idempotent request and blocks deprecated global-code paths", async () => {
  const store = createMemoryTokenStore();
  store.replace(tokenResponse);
  let calls = 0;
  const client = createApiClient(
    { mode: "real", baseUrl: "https://api.example.test" },
    store,
    async () => {
      calls += 1;
      return jsonResponse(401, envelope({ success: false, code: "TOKEN_EXPIRED" }));
    },
  );

  const result = await client.request({ path: "/api/v1/community/boards", method: "POST", body: { title: "test" } });
  assert.equal(result.ok, false);
  assert.equal(calls, 1);
  await assert.rejects(
    client.request({ path: "/api/v1/coupons/never-put-codes-in-urls/redemptions", method: "POST" }),
    /Global coupon-code/,
  );
});

test("encodes structured query values while retaining a path-only API boundary", async () => {
  const store = createMemoryTokenStore();
  const calls = [];
  const client = createApiClient(
    { mode: "real", baseUrl: "https://api.example.test" },
    store,
    async (url) => {
      calls.push(String(url));
      return jsonResponse(200, envelope({ data: [] }));
    },
  );

  await client.request({ path: "/api/v1/community/theme-rooms", query: { locale: "zh-Hans", includeArchived: false } });
  assert.equal(calls[0], "https://api.example.test/api/v1/community/theme-rooms?locale=zh-Hans&includeArchived=false");
  await assert.rejects(
    client.request({ path: "/api/v1/community/theme-rooms?locale=ko" }),
    /without query/,
  );
});

test("API foundation modules never use durable browser storage or console logging", async () => {
  const source = await Promise.all([
    "client.ts",
    "config.ts",
    "data-source.ts",
    "locale.ts",
    "response.ts",
    "session.ts",
  ].map((file) => readFile(new URL(`../lib/api/${file}`, import.meta.url), "utf8")));
  const executable = source.join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(executable, /(?:localStorage|sessionStorage|indexedDB|console\.)/);
});
