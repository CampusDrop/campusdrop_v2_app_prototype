export type ApiEnvelope<T> = {
  success: boolean;
  data: T | null;
  error: {
    code?: string;
    message?: string;
    details?: Record<string, string> | null;
  } | null;
  timestamp: string;
  traceId: string | null;
};

export type ApiFailureKind =
  | "AUTHENTICATION_REQUIRED"
  | "VERIFICATION_REQUIRED"
  | "CONFLICT"
  | "GONE"
  | "VALIDATION"
  | "NETWORK"
  | "INVALID_RESPONSE"
  | "HTTP";

export type ApiFailure = {
  kind: ApiFailureKind;
  status: number | null;
  code: string | null;
  traceId: string | null;
};

export type ApiResult<T> =
  | { ok: true; data: T; traceId: string | null }
  | { ok: false; error: ApiFailure };

function failureKind(status: number): ApiFailureKind {
  switch (status) {
    case 401:
      return "AUTHENTICATION_REQUIRED";
    case 403:
      return "VERIFICATION_REQUIRED";
    case 409:
      return "CONFLICT";
    case 410:
      return "GONE";
    case 422:
      return "VALIDATION";
    default:
      return "HTTP";
  }
}

function isEnvelope(value: unknown): value is ApiEnvelope<unknown> {
  return typeof value === "object" && value !== null && "success" in value && "timestamp" in value;
}

export function parseApiResponse<T>(status: number, body: unknown): ApiResult<T> {
  if (!isEnvelope(body)) {
    return { ok: false, error: { kind: "INVALID_RESPONSE", status, code: null, traceId: null } };
  }

  if (status >= 200 && status < 300 && body.success) {
    return { ok: true, data: body.data as T, traceId: body.traceId ?? null };
  }

  return {
    ok: false,
    error: {
      kind: failureKind(status),
      status,
      code: body.error?.code ?? null,
      traceId: body.traceId ?? null,
    },
  };
}

export function networkFailure(): ApiFailure {
  return { kind: "NETWORK", status: null, code: null, traceId: null };
}
