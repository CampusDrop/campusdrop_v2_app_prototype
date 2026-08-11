/**
 * API boundary for the daily-exploration and personal-coupon screens.
 *
 * The application foundation owns authentication and the concrete HTTP client.
 * It can install that client through `setDailyRewardsTransport`; this module
 * deliberately does not create tokens, headers, or an alternate fetch client.
 */

export type ApiMethod = "GET" | "POST";

export type ApiRequest = {
  method: ApiMethod;
  path: string;
  body?: unknown;
};

export type DailyRewardsTransport = {
  request<T>(request: ApiRequest): Promise<T>;
};

export class DailyRewardsApiError extends Error {
  constructor(public readonly status: number, message = "Request failed") {
    super(message);
    this.name = "DailyRewardsApiError";
  }
}

type ApiEnvelope<T> = { data: T };

export type DailyQuizOption = { id: string; order: number; label: string };

export type DailyTarget = {
  eventId: string;
  targetOrder: number;
  artifactId: string;
  artifactName: string;
  placeName: string | null;
  clueText: string | null;
  estimatedMinutes: number | null;
  xpReward: number;
  quizPrompt: string | null;
  quizOptions: DailyQuizOption[];
  availabilityStatus: string;
  validation: { arrivalVerified: boolean; quizPassed: boolean };
  userRun: { runId: string | null; status: string; attemptCount: number | null; discovered: boolean | null; startedAt: string | null };
};

export type DailyExploration = {
  eventId: string;
  eventStatus: string;
  availabilityStatus: string;
  seasonKey: string;
  eventDate: string;
  artifactName: string;
  targetCount: number;
  currentTargetOrder: number | null;
  targets: DailyTarget[];
};

export type CouponStatus = "AVAILABLE" | "USED" | "EXPIRED" | "REVOKED";

export type CouponGrant = {
  grantId: string;
  benefitType: string;
  benefitValue: number;
  status: CouponStatus;
  grantedAt?: string;
  expiresAt: string | null;
  usedAt?: string | null;
};

export type CouponPinDetail = CouponGrant & { pin: string | null; pinLast4: string | null };
export type CouponRedemptionIntent = { intentToken: string; branch: { name: string; address: string | null }; expiresAt: string };
export type CouponPinRedemption = { redemptionId: string; branch: { name: string; address: string | null }; redeemedAt: string; idempotent: boolean };

let transport: DailyRewardsTransport | null = null;
let selectedCouponGrantId: string | null = null;
let pendingCouponRedemptionIntent: CouponRedemptionIntent | null = null;

export function setDailyRewardsTransport(nextTransport: DailyRewardsTransport | null) {
  transport = nextTransport;
}

/** Volatile navigation hand-off only; never writes to browser storage or URLs. */
export function setSelectedCouponGrantId(grantId: string | null) {
  selectedCouponGrantId = grantId;
}

export function getSelectedCouponGrantId() {
  return selectedCouponGrantId;
}

/** Short-lived redemption intent hand-off; intentionally in memory only. */
export function setPendingCouponRedemptionIntent(intent: CouponRedemptionIntent | null) {
  pendingCouponRedemptionIntent = intent;
}

export function getPendingCouponRedemptionIntent() {
  return pendingCouponRedemptionIntent;
}

function getTransport() {
  if (!transport) throw new DailyRewardsApiError(0, "Daily rewards transport is not configured");
  return transport;
}

async function requestData<T>(request: ApiRequest) {
  const response = await getTransport().request<ApiEnvelope<T> | T>(request);
  return "data" in (response as ApiEnvelope<T>) ? (response as ApiEnvelope<T>).data : response as T;
}

export const dailyRewardsRepository = {
  getDailyExploration(locale: string) {
    return requestData<DailyExploration | null>({ method: "GET", path: `/api/v1/me/daily-exploration?locale=${encodeURIComponent(locale)}` });
  },
  startDailyRun(eventId: string, idempotencyKey: string) {
    return requestData<unknown>({ method: "POST", path: "/api/v1/daily-artifacts/runs", body: { eventId, idempotencyKey } });
  },
  verifyArrival(runId: string, location: { latitude: number; longitude: number; accuracyMeters: number }, idempotencyKey: string) {
    // Location is passed directly to the transport and is intentionally not retained here.
    return requestData<unknown>({ method: "POST", path: `/api/v1/daily-artifacts/runs/${encodeURIComponent(runId)}/arrival-verifications`, body: { ...location, idempotencyKey } });
  },
  submitQuiz(runId: string, optionId: string, idempotencyKey: string) {
    return requestData<unknown>({ method: "POST", path: `/api/v1/daily-artifacts/runs/${encodeURIComponent(runId)}/quiz-attempts`, body: { optionId, idempotencyKey } });
  },
  discover(runId: string, idempotencyKey: string) {
    return requestData<unknown>({ method: "POST", path: `/api/v1/daily-artifacts/runs/${encodeURIComponent(runId)}/discoveries`, body: { idempotencyKey } });
  },
  listAvailableCoupons() {
    return requestData<CouponGrant[]>({ method: "GET", path: "/api/v1/me/coupons?status=AVAILABLE" });
  },
  scanCafeQr(qrPayload: string) {
    return requestData<CouponRedemptionIntent>({ method: "POST", path: "/api/v1/coupon-redemption-intents", body: { qrPayload } });
  },
  getCouponPin(grantId: string) {
    return requestData<CouponPinDetail>({ method: "GET", path: `/api/v1/me/coupons/${encodeURIComponent(grantId)}` });
  },
  redeemCoupon(intentToken: string, grantId: string, pin: string) {
    return requestData<CouponPinRedemption>({ method: "POST", path: "/api/v1/coupon-redemption-intents/redeem", body: { intentToken, grantId, pin } });
  },
};
