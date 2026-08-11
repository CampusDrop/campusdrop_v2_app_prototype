import type { ApiConfig } from "./config";
import { networkFailure, parseApiResponse, type ApiResult } from "./response";
import type { TokenResponse, TokenStore } from "./session";

type FetchLike = typeof fetch;

export type ApiRequest = {
  path: string;
  /** Query is encoded by the shared client; paths themselves never contain query text. */
  query?: Record<string, string | number | boolean | undefined>;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: HeadersInit;
  authenticated?: boolean;
};

export type ApiClient = {
  request: <T>(request: ApiRequest) => Promise<ApiResult<T>>;
};

function isSafeToReplay(method: string, headers: Headers): boolean {
  return method === "GET" || method === "HEAD" || method === "OPTIONS" || headers.has("Idempotency-Key");
}

function assertSafeApiPath(path: string) {
  if (!path.startsWith("/api/v1/") || path.includes("?") || path.includes("#")) {
    throw new Error("API paths must be relative /api/v1 paths without query or fragment data.");
  }

  if (/^\/api\/v1\/coupons(?:\/|$)/.test(path)) {
    throw new Error("Global coupon-code paths are not permitted.");
  }
}

function requestUrl(baseUrl: string, path: string, query?: ApiRequest["query"]) {
  assertSafeApiPath(path);
  const url = new URL(`${baseUrl}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function isTokenResponse(value: unknown): value is TokenResponse {
  return typeof value === "object" && value !== null &&
    "accessToken" in value && "refreshToken" in value && "expiresAt" in value && "userId" in value && "schoolVerified" in value;
}

export function createApiClient(
  config: ApiConfig,
  tokenStore: TokenStore,
  fetchImpl: FetchLike = fetch,
): ApiClient {
  if (config.mode !== "real" || !config.baseUrl) {
    return {
      async request() {
        return { ok: false, error: { kind: "HTTP", status: 503, code: "API_MODE_DEMO", traceId: null } };
      },
    };
  }

  let refreshInFlight: Promise<boolean> | null = null;

  async function refresh(): Promise<boolean> {
    if (refreshInFlight) return refreshInFlight;
    const session = tokenStore.get();
    if (!session) return false;

    refreshInFlight = (async () => {
      try {
        const response = await fetchImpl(requestUrl(config.baseUrl!, "/api/v1/auth/refresh"), {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ refreshToken: session.refreshToken }),
        });
        const body = await readJson(response);
        if (!response.ok || !isTokenResponse(body)) {
          tokenStore.clear();
          return false;
        }
        tokenStore.replace(body);
        return true;
      } catch {
        tokenStore.clear();
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();

    return refreshInFlight;
  }

  async function send<T>(request: ApiRequest, retried: boolean): Promise<ApiResult<T>> {
    const method = request.method ?? "GET";
    const headers = new Headers(request.headers);
    headers.set("Accept", "application/json");

    if (request.body !== undefined) headers.set("Content-Type", "application/json");
    if (request.authenticated !== false) {
      const accessToken = tokenStore.get()?.accessToken;
      if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    }

    const url = requestUrl(config.baseUrl!, request.path, request.query);
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method,
        headers,
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
      });
    } catch {
      return { ok: false, error: networkFailure() };
    }

    const body = await readJson(response);
    const result = parseApiResponse<T>(response.status, body);
    if (result.ok || response.status !== 401 || retried || !isSafeToReplay(method, headers)) return result;

    return (await refresh()) ? send<T>(request, true) : result;
  }

  return { request: (request) => send(request, false) };
}
