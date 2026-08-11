import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const { createApiClient } = await import("../lib/api/client.ts");
const { authVerificationGuidance, createAuthVerificationRepository } = await import("../lib/api/auth-verification.ts");
const { getApiConfig } = await import("../lib/api/config.ts");
const { createFriendsApi, friendApiGuidance } = await import("../lib/api/friends.ts");
const { toOutboundLocale, isApiLocale } = await import("../lib/api/locale.ts");
const { createMyRepository } = await import("../lib/api/my.ts");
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

test("uses the contract dev-login endpoint only when explicit local demo mode enables it", async () => {
  const store = createMemoryTokenStore();
  const calls = [];
  const client = createApiClient(
    { mode: "demo", baseUrl: "https://api.example.test" },
    store,
    async (url, init) => {
      calls.push({ url: String(url), method: init?.method, body: init?.body, headers: new Headers(init?.headers) });
      return jsonResponse(200, envelope({ data: tokenResponse }));
    },
  );
  const disabled = createAuthVerificationRepository({
    dataSource: { mode: "demo" }, client, tokenStore: store, devLoginEnabled: false,
  });
  assert.deepEqual(await disabled.startSignIn("kakao"), { kind: "DEMO_READY" });
  assert.equal(calls.length, 0);

  const enabled = createAuthVerificationRepository({
    dataSource: { mode: "demo" }, client, tokenStore: store, devLoginEnabled: true, deviceId: () => "local-device",
  });
  assert.deepEqual(await enabled.startSignIn("google"), { kind: "AUTHENTICATED", schoolVerified: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.example.test/api/v1/auth/dev-login");
  assert.equal(calls[0].method, "POST");
  assert.deepEqual(JSON.parse(calls[0].body), { deviceId: "local-device", displayName: "google-demo" });
  assert.equal(calls[0].headers.has("Authorization"), false);

  const production = createAuthVerificationRepository({
    dataSource: { mode: "real", client }, client, tokenStore: store, devLoginEnabled: true,
  });
  assert.deepEqual(await production.startSignIn("apple"), { kind: "EXTERNAL_AUTH_UNAVAILABLE" });
  assert.equal(calls.length, 1);
});

test("uses school email request and confirm endpoints, then marks only a successful session verified", async () => {
  const store = createMemoryTokenStore();
  store.replace({ ...tokenResponse, schoolVerified: false });
  const calls = [];
  const client = createApiClient(
    { mode: "real", baseUrl: "https://api.example.test" },
    store,
    async (url, init) => {
      calls.push({ url: String(url), method: init?.method, body: init?.body, headers: new Headers(init?.headers) });
      return jsonResponse(200, envelope());
    },
  );
  const repository = createAuthVerificationRepository({ dataSource: { mode: "real", client }, client, tokenStore: store });

  assert.deepEqual(await repository.requestSchoolEmail("student@sju.ac.kr"), { ok: true, mode: "remote" });
  assert.equal(store.get()?.schoolVerified, false);
  assert.deepEqual(await repository.confirmSchoolEmail("240724"), { ok: true, mode: "remote" });
  assert.equal(store.get()?.schoolVerified, true);
  assert.deepEqual(calls.map((call) => call.url), [
    "https://api.example.test/api/v1/verification/school-email/request",
    "https://api.example.test/api/v1/verification/school-email/confirm",
  ]);
  assert.deepEqual(calls.map((call) => JSON.parse(call.body)), [
    { email: "student@sju.ac.kr" },
    { code: "240724" },
  ]);
  assert.ok(calls.every((call) => call.headers.get("Authorization") === "Bearer fresh-access-token"));
});

test("gives the onboarding guidance required for authentication and verification failures", () => {
  assert.match(authVerificationGuidance({ kind: "AUTHENTICATION_REQUIRED", status: 401, code: null, traceId: null }), /다시 로그인/);
  assert.match(authVerificationGuidance({ kind: "VERIFICATION_REQUIRED", status: 403, code: null, traceId: null }), /다시 시작/);
  assert.match(authVerificationGuidance({ kind: "VALIDATION", status: 422, code: null, traceId: null }), /6자리/);
});

test("encodes structured query values while retaining a path-only API boundary", async () => {
  const store = createMemoryTokenStore();
  store.replace(tokenResponse);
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
  await client.request({ path: "/api/v1/me/overview", query: { locale: "zh-Hans", historyLimit: 30 } });
  assert.equal(calls[1], "https://api.example.test/api/v1/me/overview?locale=zh-Hans&historyLimit=30");
  await assert.rejects(
    client.request({ path: "/api/v1/community/theme-rooms?locale=ko" }),
    /without query/,
  );
});

test("MY/profile repository uses only current personal endpoints and canonicalizes outbound Chinese", async () => {
  const calls = [];
  const client = {
    request: async (request) => {
      calls.push(request);
      return { ok: true, data: {} };
    },
  };
  const repository = createMyRepository(client);
  await repository.getOverview("zh");
  await repository.getLevel("ko", 30);
  await repository.getArtifacts("ko", "2026-summer");
  await repository.updateProfile({ displayName: "Explorer", bio: null, avatarUrl: null });
  await repository.updateLanguage({ appLocale: "zh-Hans", gameLocales: ["ko", "zh-Hans"] });
  await repository.getInterests("ja");
  await repository.updateInterests(["game"]);
  await repository.getHobbies("en");
  await repository.updateHobbies(["running"]);
  await repository.getNotificationPreferences();
  await repository.updateNotificationPreferences({ dailyExplorationEnabled: true, expeditionEnabled: true, communityEnabled: false, marketingEnabled: false });
  assert.deepEqual(calls.map((call) => call.path), [
    "/api/v1/me/overview", "/api/v1/me/level", "/api/v1/me/artifacts", "/api/v1/me/profile", "/api/v1/me/language",
    "/api/v1/me/interests", "/api/v1/me/interests", "/api/v1/me/hobbies", "/api/v1/me/hobbies", "/api/v1/me/notification-preferences", "/api/v1/me/notification-preferences",
  ]);
  assert.deepEqual(calls[0].query, { locale: "zh-Hans" });
  assert.deepEqual(calls[1].query, { locale: "ko", historyLimit: 30 });
  assert.deepEqual(calls[2].query, { locale: "ko", seasonKey: "2026-summer" });
  assert.deepEqual(calls[6].body, { codes: ["game"] });
  assert.deepEqual(calls[10].body, { dailyExplorationEnabled: true, expeditionEnabled: true, communityEnabled: false, marketingEnabled: false });
  assert.doesNotMatch(JSON.stringify(calls), /\/api\/v1\/coupons\//);
});

test("uses only the contracted friend-list and opaque QR endpoints", async () => {
  const requests = [];
  const client = {
    async request(request) {
      requests.push(request);
      if (request.path === "/api/v1/friends") return { ok: true, data: [], traceId: null };
      if (request.path === "/api/v1/friends/qr") return { ok: true, data: { token: crypto.randomUUID(), expiresAt: "2026-08-11T00:05:00.000Z" }, traceId: null };
      return { ok: true, data: { friends: true }, traceId: null };
    },
  };
  const friends = createFriendsApi(client);

  await friends.list();
  const issued = await friends.issueQr();
  assert.equal(issued.ok, true);
  const token = issued.ok ? issued.data.token : "";
  await friends.confirmQr(token);

  assert.deepEqual(requests, [
    { path: "/api/v1/friends" },
    { path: "/api/v1/friends/qr", method: "POST" },
    { path: "/api/v1/friends/qr/confirm", method: "POST", body: { token } },
  ]);
});

test("gives clear sign-in and school-verification guidance for friend APIs", () => {
  assert.match(friendApiGuidance({ kind: "AUTHENTICATION_REQUIRED" }), /로그인/);
  assert.match(friendApiGuidance({ kind: "VERIFICATION_REQUIRED" }), /학교 인증/);
});

test("API foundation modules never use durable browser storage or console logging", async () => {
  const source = await Promise.all([
    "client.ts",
    "auth-verification.ts",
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

test("friend QR wiring keeps opaque tokens out of durable storage, routes, and logs", async () => {
  const source = await Promise.all([
    readFile(new URL("../lib/api/friends.ts", import.meta.url), "utf8"),
    readFile(new URL("../components/prototype/screens/FriendQrScanScreen.tsx", import.meta.url), "utf8"),
  ]);
  const executable = source.join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(executable, /(?:localStorage|sessionStorage|indexedDB|console\.|URLSearchParams|router\.(?:push|replace)\([^)]*token)/);
  assert.doesNotMatch(executable, /campusdrop:\/\/friend\//);
  assert.match(source[0], /\/api\/v1\/friends\/qr/);
  assert.match(source[0], /\/api\/v1\/friends\/qr\/confirm/);
  assert.match(source[1], /friendsApi\.issueQr/);
  assert.match(source[1], /QRCode\.toCanvas/);
});
