import type { ApiResult } from "@/lib/api/response";
import { toOutboundLocale, type ApiLocale, type OutboundLocale } from "@/lib/api/locale";
import type { PrototypeDataSource } from "@/lib/api/data-source";
import { expeditions } from "./data";

export type ExpeditionMemberPreview = {
  displayName: string | null;
  avatarUrl: string | null;
  role: string;
  completedThemeCount: number;
  representativeTrait: string | null;
};

export type Expedition = {
  id: string;
  campusId: string;
  themeId: string;
  themeVersionId: string;
  locale: ApiLocale;
  title: string;
  maxMembers: number;
  memberCount: number;
  members: ExpeditionMemberPreview[];
  theme: { id: string; title: string; imageUrl: string };
  startsAt?: string | null;
  meetingPlace?: string | null;
  recruitmentMode?: "OPEN" | "INVITE_ONLY";
  hasJoined: boolean;
  canJoin: boolean;
  joinBlockedReason: string | null;
  scheduledState: "UNSCHEDULED" | "UPCOMING" | "IN_PROGRESS";
};

export type CreateExpeditionInput = {
  campusId: string;
  themeId: string;
  title: string;
  maxMembers: number;
  locale: OutboundLocale;
  startsAt: string | null;
  meetingPlace: string | null;
  recruitmentMode: "OPEN" | "INVITE_ONLY";
};

function invalidResult<T>(): ApiResult<T> {
  return { ok: false, error: { kind: "INVALID_RESPONSE", status: 200, code: null, traceId: null } };
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function mapMember(value: unknown): ExpeditionMemberPreview | null {
  if (!isRecord(value)) return null;
  const role = asString(value.role);
  const completedThemeCount = asNumber(value.completedThemeCount);
  if (role === null || completedThemeCount === null) return null;
  return {
    displayName: asString(value.displayName),
    avatarUrl: asString(value.avatarUrl),
    role,
    completedThemeCount,
    representativeTrait: asString(value.representativeTrait),
  };
}

/** Converts the public, deliberately ID-free member previews into a screen model. */
export function mapExpedition(value: unknown): Expedition | null {
  if (!isRecord(value) || !isRecord(value.theme) || !Array.isArray(value.members)) return null;
  const id = asString(value.id);
  const campusId = asString(value.campusId);
  const themeId = asString(value.themeId);
  const themeVersionId = asString(value.themeVersionId);
  const locale = asString(value.locale);
  const title = asString(value.title);
  const maxMembers = asNumber(value.maxMembers);
  const memberCount = asNumber(value.memberCount);
  const themeIdFromCard = asString(value.theme.id);
  const themeTitle = asString(value.theme.title);
  const imageUrl = asString(value.theme.imageUrl);
  if (
    !id || !campusId || !themeId || !themeVersionId || !title || maxMembers === null || memberCount === null ||
    !themeIdFromCard || !themeTitle || !imageUrl ||
    (locale !== "ko" && locale !== "en" && locale !== "ja" && locale !== "zh-Hans") ||
    typeof value.hasJoined !== "boolean" || typeof value.canJoin !== "boolean" ||
    (value.scheduledState !== "UNSCHEDULED" && value.scheduledState !== "UPCOMING" && value.scheduledState !== "IN_PROGRESS")
  ) return null;

  const members = value.members.map(mapMember);
  if (members.some((member) => member === null)) return null;
  const recruitmentMode = value.recruitmentMode === "OPEN" || value.recruitmentMode === "INVITE_ONLY"
    ? value.recruitmentMode
    : undefined;
  return {
    id,
    campusId,
    themeId,
    themeVersionId,
    locale,
    title,
    maxMembers,
    memberCount,
    members: members as ExpeditionMemberPreview[],
    theme: { id: themeIdFromCard, title: themeTitle, imageUrl },
    startsAt: asString(value.startsAt),
    meetingPlace: asString(value.meetingPlace),
    recruitmentMode,
    hasJoined: value.hasJoined,
    canJoin: value.canJoin,
    joinBlockedReason: asString(value.joinBlockedReason),
    scheduledState: value.scheduledState,
  };
}

function mapResult(result: ApiResult<unknown>): ApiResult<Expedition> {
  if (!result.ok) return result;
  const expedition = mapExpedition(result.data);
  return expedition ? { ...result, data: expedition } : invalidResult();
}

function demoExpedition(index: number): Expedition {
  const item = expeditions[index] ?? expeditions[0];
  return {
    id: item.id,
    campusId: "demo-campus",
    themeId: item.themeId,
    themeVersionId: "demo-theme-version",
    locale: "ko",
    title: item.title,
    maxMembers: item.capacity,
    memberCount: item.members,
    members: [],
    theme: { id: item.themeId, title: item.themeId === "missing-key" ? "사라진 총장의 열쇠" : "시간표에 없는 강의실", imageUrl: "" },
    startsAt: null,
    meetingPlace: item.cafe,
    recruitmentMode: "OPEN",
    hasJoined: index === 0,
    canJoin: !item.full,
    joinBlockedReason: item.full ? "EXPEDITION_FULL" : null,
    scheduledState: "UPCOMING",
  };
}

function demoResult<T>(data: T): ApiResult<T> {
  return { ok: true, data, traceId: null };
}

/**
 * The only client-side adapter for expedition endpoints. It sends neither
 * coordinates nor member identifiers; membership is derived by the server.
 */
export function createExpeditionRepository(source: PrototypeDataSource) {
  return {
    async list(): Promise<ApiResult<Expedition[]>> {
      if (source.mode === "demo") return demoResult(expeditions.map((_, index) => demoExpedition(index)));
      const result = await source.client.request<unknown>({ path: "/api/v1/expeditions" });
      if (!result.ok) return result;
      if (!Array.isArray(result.data)) return invalidResult();
      const mapped = result.data.map(mapExpedition);
      return mapped.some((item) => item === null)
        ? invalidResult()
        : { ...result, data: mapped as Expedition[] };
    },

    async get(expeditionId: string): Promise<ApiResult<Expedition>> {
      if (source.mode === "demo") {
        const index = expeditions.findIndex((item) => item.id === expeditionId);
        return demoResult(demoExpedition(index < 0 ? 0 : index));
      }
      return mapResult(await source.client.request<unknown>({ path: `/api/v1/expeditions/${encodeURIComponent(expeditionId)}` }));
    },

    async create(input: CreateExpeditionInput): Promise<ApiResult<Expedition>> {
      if (source.mode === "demo") return demoResult(demoExpedition(0));
      return mapResult(await source.client.request<unknown>({
        path: "/api/v1/expeditions",
        method: "POST",
        body: {
          campusId: input.campusId,
          themeId: input.themeId,
          title: input.title,
          maxMembers: input.maxMembers,
          locale: toOutboundLocale(input.locale),
          contentLocale: toOutboundLocale(input.locale),
          startsAt: input.startsAt,
          meetingPlace: input.meetingPlace,
          recruitmentMode: input.recruitmentMode,
        },
      }));
    },

    async join(expeditionId: string): Promise<ApiResult<void>> {
      if (source.mode === "demo") return demoResult(undefined);
      const result = await source.client.request<unknown>({
        path: `/api/v1/expeditions/${encodeURIComponent(expeditionId)}/join`,
        method: "POST",
      });
      return result.ok ? { ok: true, data: undefined, traceId: result.traceId } : result;
    },
  };
}

export function expeditionFailureMessage(result: ApiResult<unknown>): string {
  if (result.ok) return "";
  switch (result.error.kind) {
    case "AUTHENTICATION_REQUIRED": return "로그인이 필요해요. 다시 로그인한 뒤 이용해 주세요.";
    case "VERIFICATION_REQUIRED": return "탐험대 기능은 학교 인증을 완료한 뒤 이용할 수 있어요.";
    case "CONFLICT": return "선택한 테마의 공개 버전이 없거나 함께 사용할 수 있는 언어가 없어요.";
    case "VALIDATION": return "현재 언어 또는 참여 조건으로는 이 요청을 처리할 수 없어요. 프로필과 언어 설정을 확인해 주세요.";
    case "NETWORK": return "네트워크를 확인한 뒤 다시 시도해 주세요.";
    default: return "탐험대 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
}
