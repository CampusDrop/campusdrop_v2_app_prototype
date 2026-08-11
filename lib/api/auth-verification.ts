import type { ApiClient } from "./client";
import type { PrototypeDataSource } from "./data-source";
import type { ApiFailure, ApiResult } from "./response";
import type { TokenResponse, TokenStore } from "./session";

export type DemoAuthProvider = "kakao" | "google" | "apple";

export type AuthStartResult =
  | { kind: "DEMO_READY" }
  | { kind: "AUTHENTICATED"; schoolVerified: boolean }
  | { kind: "EXTERNAL_AUTH_UNAVAILABLE" }
  | { kind: "FAILED"; error: ApiFailure };

export type VerificationResult =
  | { ok: true; mode: "demo" | "remote" }
  | { ok: false; error: ApiFailure };

type AuthVerificationDependencies = {
  dataSource: PrototypeDataSource;
  client: ApiClient;
  tokenStore: TokenStore;
  devLoginEnabled?: boolean;
  deviceId?: () => string;
};

function demoDeviceId() {
  return `campusdrop-demo-${crypto.randomUUID()}`;
}

function verificationClient(
  dataSource: PrototypeDataSource,
  client: ApiClient,
  devLoginEnabled: boolean,
): ApiClient | null {
  if (dataSource.mode === "real") return dataSource.client;
  return devLoginEnabled ? client : null;
}

function toVerificationResult(result: ApiResult<unknown>, mode: "demo" | "remote"): VerificationResult {
  return result.ok ? { ok: true, mode } : { ok: false, error: result.error };
}

/**
 * Owns only the endpoints required before profile setup. Tokens stay in the
 * API foundation's memory store; this repository never persists them.
 */
export function createAuthVerificationRepository({
  dataSource,
  client,
  tokenStore,
  devLoginEnabled = false,
  deviceId = demoDeviceId,
}: AuthVerificationDependencies) {
  const canUseDevLogin = dataSource.mode === "demo" && devLoginEnabled;

  return {
    async startSignIn(provider: DemoAuthProvider): Promise<AuthStartResult> {
      if (dataSource.mode === "real") return { kind: "EXTERNAL_AUTH_UNAVAILABLE" };
      if (!canUseDevLogin) return { kind: "DEMO_READY" };

      const result = await client.request<TokenResponse>({
        path: "/api/v1/auth/dev-login",
        method: "POST",
        body: { deviceId: deviceId(), displayName: `${provider}-demo` },
        authenticated: false,
      });
      if (!result.ok) return { kind: "FAILED", error: result.error };

      tokenStore.replace(result.data);
      return { kind: "AUTHENTICATED", schoolVerified: result.data.schoolVerified };
    },

    async requestSchoolEmail(email: string): Promise<VerificationResult> {
      const endpointClient = verificationClient(dataSource, client, canUseDevLogin);
      if (!endpointClient) return { ok: true, mode: "demo" };

      const result = await endpointClient.request({
        path: "/api/v1/verification/school-email/request",
        method: "POST",
        body: { email },
      });
      return toVerificationResult(result, dataSource.mode === "real" ? "remote" : "demo");
    },

    async confirmSchoolEmail(code: string): Promise<VerificationResult> {
      const endpointClient = verificationClient(dataSource, client, canUseDevLogin);
      if (!endpointClient) return { ok: true, mode: "demo" };

      const result = await endpointClient.request({
        path: "/api/v1/verification/school-email/confirm",
        method: "POST",
        body: { code },
      });
      if (result.ok) {
        const session = tokenStore.get();
        if (session) tokenStore.replace({ ...session, schoolVerified: true });
      }
      return toVerificationResult(result, dataSource.mode === "real" ? "remote" : "demo");
    },
  };
}

export function authVerificationGuidance(error: ApiFailure): string {
  switch (error.status) {
    case 401:
      return "로그인이 만료됐어요. 다시 로그인한 뒤 학교 인증을 이어가 주세요.";
    case 403:
      return "이 계정은 지금 인증을 진행할 수 없어요. 학교 이메일 인증을 다시 시작해 주세요.";
    case 422:
      return "세종대학교 이메일과 6자리 인증 코드를 다시 확인해 주세요.";
    default:
      return "인증 요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
}
