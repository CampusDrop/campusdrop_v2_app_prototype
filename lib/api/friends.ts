import type { ApiClient } from "./client";
import type { ApiResult } from "./response";

export type FriendSummary = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
};

export type FriendQrToken = {
  token: string;
  expiresAt: string;
};

export type FriendQrConfirmation = {
  friends: true;
};

/**
 * Contract-bound friend API. QR values returned or submitted here are opaque
 * one-time credentials; callers must keep them in component memory only.
 */
export function createFriendsApi(client: ApiClient) {
  return {
    list: (): Promise<ApiResult<FriendSummary[]>> => client.request({ path: "/api/v1/friends" }),
    issueQr: (): Promise<ApiResult<FriendQrToken>> => client.request({ path: "/api/v1/friends/qr", method: "POST" }),
    confirmQr: (token: string): Promise<ApiResult<FriendQrConfirmation>> => client.request({
      path: "/api/v1/friends/qr/confirm",
      method: "POST",
      body: { token },
    }),
  };
}

export function friendApiGuidance(error: { kind: string }): string {
  if (error.kind === "AUTHENTICATION_REQUIRED") return "로그인이 필요해요. 다시 로그인한 뒤 친구 기능을 이용해 주세요.";
  if (error.kind === "VERIFICATION_REQUIRED") return "학교 인증을 마치면 친구 기능을 이용할 수 있어요.";
  return "친구 정보를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
}
