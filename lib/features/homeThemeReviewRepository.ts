export type FeatureLocale = "ko" | "en" | "ja" | "zh-Hans" | "zh";
export type CanonicalFeatureLocale = Exclude<FeatureLocale, "zh">;

export function normalizeFeatureLocale(locale: FeatureLocale): CanonicalFeatureLocale {
  return locale === "zh" ? "zh-Hans" : locale;
}

export type FeatureRequest = {
  method: "GET" | "POST" | "PUT";
  path: string;
  body?: unknown;
};

export type FeatureResponse<T> = { status: number; body: T };

/**
 * The app's authenticated transport can be supplied here by the host app. This
 * feature intentionally does not know how access tokens are stored or refreshed.
 */
export type FeatureRequestAdapter = {
  request: <T>(request: FeatureRequest) => Promise<FeatureResponse<T>>;
};

export class FeatureApiError extends Error {
  constructor(public readonly status: number, message = "Request failed") {
    super(message);
    this.name = "FeatureApiError";
  }
}

type ApiEnvelope<T> = { success?: boolean; data?: T | null; error?: { message?: string } | null };
type UnknownRecord = Record<string, unknown>;

export type PublicTheme = {
  id: string;
  title: string;
  summary: string;
  description?: string;
  itinerary?: string | null;
  safetyNote?: string | null;
  image: { imageUrl: string; altText: string };
  difficulty: string;
  estimatedSeconds: number;
  maxPlayers: number;
  completedByMe: boolean;
  likeCount: number;
  reviewCount: number;
  averageRating: number | null;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  categoryCode: string | null;
  labels: string[];
  availability: { status: "AVAILABLE" | "CLOSED"; displaySchedule: string; nextOpeningAt: string | null } | null;
};

export type ThemeReview = {
  id: string;
  rating: number;
  body: string | null;
  containsSpoilers: boolean;
  spoilerProtected: boolean;
  createdAt: string;
  author: { displayName: string | null; avatarUrl: string | null };
  reactionCount: number;
  myReaction: string | null;
  contentLocale: CanonicalFeatureLocale | null;
};

export type HomeSummary = {
  viewer: { displayName: string | null; schoolVerified: boolean; avatarUrl: string | null; xpTotal: number; level: number; levelTitle: string; nextLevelXp: number | null };
  // This is deliberately only progress metadata. Targets, clues, quizzes and map data are discarded.
  dailyExploration: { targetCount: number; currentTargetOrder: number | null; status: string | null } | null;
  rankedThemes: PublicTheme[];
  availableThemes: PublicTheme[];
  newThemes: PublicTheme[];
  compatibleExpeditions: Array<{ id: string; title: string; memberCount: number; maxMembers: number; scheduledState: string; theme: { id: string; title: string; imageUrl: string } }>;
  coupons: { availableCount: number; usedCount: number; expiredCount: number; featuredAvailableCoupon: { grantId: string; benefitType: string; benefitValue: number; expiresAt: string | null } | null };
};

export type ThemeListOptions = {
  locale: FeatureLocale;
  availability?: "AVAILABLE" | "CLOSED";
  category?: string;
  sort?: "TITLE" | "POPULAR" | "RATING" | "NEWEST";
  completed?: boolean;
};

export type HomeThemeReviewRepository = {
  getHome(locale: FeatureLocale): Promise<HomeSummary>;
  listThemes(options: ThemeListOptions): Promise<PublicTheme[]>;
  getTheme(themeId: string, locale: FeatureLocale): Promise<PublicTheme>;
  setLike(themeId: string, enabled: boolean): Promise<{ enabled: boolean; likeCount: number | null }>;
  setBookmark(themeId: string, enabled: boolean): Promise<{ enabled: boolean }>;
  listBookmarks(locale: FeatureLocale): Promise<PublicTheme[]>;
  listReviews(themeId: string): Promise<ThemeReview[]>;
  createReview(themeId: string, review: { rating: number; body: string; containsSpoilers: boolean }): Promise<ThemeReview | null>;
};

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? value as UnknownRecord : {};
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function unwrap<T>(response: FeatureResponse<ApiEnvelope<T>>): T {
  const envelope = response.body ?? {};
  if (response.status < 200 || response.status >= 300 || envelope.success === false || envelope.data == null) {
    throw new FeatureApiError(response.status, envelope.error?.message);
  }
  return envelope.data;
}

function toPublicTheme(value: unknown): PublicTheme {
  const theme = asRecord(value);
  const image = asRecord(theme.image);
  const availability = theme.availability == null ? null : asRecord(theme.availability);
  return {
    id: asString(theme.id), title: asString(theme.title), summary: asString(theme.summary),
    ...(typeof theme.description === "string" ? { description: theme.description } : {}),
    ...(theme.itinerary == null || typeof theme.itinerary === "string" ? { itinerary: theme.itinerary as string | null | undefined } : {}),
    ...(theme.safetyNote == null || typeof theme.safetyNote === "string" ? { safetyNote: theme.safetyNote as string | null | undefined } : {}),
    image: { imageUrl: asString(image.imageUrl), altText: asString(image.altText) },
    difficulty: asString(theme.difficulty), estimatedSeconds: asNumber(theme.estimatedSeconds), maxPlayers: asNumber(theme.maxPlayers),
    completedByMe: asBoolean(theme.completedByMe), likeCount: asNumber(theme.likeCount), reviewCount: asNumber(theme.reviewCount),
    averageRating: typeof theme.averageRating === "number" ? theme.averageRating : null,
    likedByMe: asBoolean(theme.likedByMe), bookmarkedByMe: asBoolean(theme.bookmarkedByMe),
    categoryCode: typeof theme.categoryCode === "string" ? theme.categoryCode : null,
    labels: Array.isArray(theme.labels) ? theme.labels.filter((label): label is string => typeof label === "string") : [],
    availability: availability ? { status: availability.status === "CLOSED" ? "CLOSED" : "AVAILABLE", displaySchedule: asString(availability.displaySchedule), nextOpeningAt: typeof availability.nextOpeningAt === "string" ? availability.nextOpeningAt : null } : null,
  };
}

function toReview(value: unknown): ThemeReview {
  const review = asRecord(value);
  const author = asRecord(review.author);
  const contentLocale = asString(review.contentLocale);
  return {
    id: asString(review.id), rating: asNumber(review.rating), body: typeof review.body === "string" ? review.body : null,
    containsSpoilers: asBoolean(review.containsSpoilers), spoilerProtected: asBoolean(review.spoilerProtected), createdAt: asString(review.createdAt),
    author: { displayName: typeof author.displayName === "string" ? author.displayName : null, avatarUrl: typeof author.avatarUrl === "string" ? author.avatarUrl : null },
    reactionCount: asNumber(review.reactionCount), myReaction: typeof review.myReaction === "string" ? review.myReaction : null,
    contentLocale: contentLocale === "ko" || contentLocale === "en" || contentLocale === "ja" || contentLocale === "zh-Hans" ? contentLocale : null,
  };
}

function toHomeSummary(value: unknown): HomeSummary {
  const home = asRecord(value);
  const viewer = asRecord(home.viewer);
  const daily = home.dailyExploration == null ? null : asRecord(home.dailyExploration);
  const coupons = asRecord(home.coupons);
  const featured = coupons.featuredAvailableCoupon == null ? null : asRecord(coupons.featuredAvailableCoupon);
  const themes = (key: string) => Array.isArray(home[key]) ? home[key].map(toPublicTheme) : [];
  return {
    viewer: { displayName: typeof viewer.displayName === "string" ? viewer.displayName : null, schoolVerified: asBoolean(viewer.schoolVerified), avatarUrl: typeof viewer.avatarUrl === "string" ? viewer.avatarUrl : null, xpTotal: asNumber(viewer.xpTotal), level: asNumber(viewer.level), levelTitle: asString(viewer.levelTitle), nextLevelXp: typeof viewer.nextLevelXp === "number" ? viewer.nextLevelXp : null },
    dailyExploration: daily ? { targetCount: asNumber(daily.targetCount), currentTargetOrder: typeof daily.currentTargetOrder === "number" ? daily.currentTargetOrder : null, status: typeof asRecord(daily.userRun).status === "string" ? asRecord(daily.userRun).status as string : null } : null,
    rankedThemes: themes("rankedThemes"), availableThemes: themes("availableThemes"), newThemes: themes("newThemes"),
    compatibleExpeditions: Array.isArray(home.compatibleExpeditions) ? home.compatibleExpeditions.map((value) => {
      const expedition = asRecord(value); const theme = asRecord(expedition.theme);
      return { id: asString(expedition.id), title: asString(expedition.title), memberCount: asNumber(expedition.memberCount), maxMembers: asNumber(expedition.maxMembers), scheduledState: asString(expedition.scheduledState), theme: { id: asString(theme.id), title: asString(theme.title), imageUrl: asString(theme.imageUrl) } };
    }) : [],
    coupons: { availableCount: asNumber(coupons.availableCount), usedCount: asNumber(coupons.usedCount), expiredCount: asNumber(coupons.expiredCount), featuredAvailableCoupon: featured ? { grantId: asString(featured.grantId), benefitType: asString(featured.benefitType), benefitValue: asNumber(featured.benefitValue), expiresAt: typeof featured.expiresAt === "string" ? featured.expiresAt : null } : null },
  };
}

function query(path: string, values: Record<string, string | boolean | undefined>): string {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => { if (value !== undefined && value !== "") params.set(key, String(value)); });
  const encoded = params.toString();
  return encoded ? `${path}?${encoded}` : path;
}

export function createHomeThemeReviewRepository(adapter: FeatureRequestAdapter): HomeThemeReviewRepository {
  return {
    async getHome(locale) { return toHomeSummary(unwrap(await adapter.request<ApiEnvelope<unknown>>({ method: "GET", path: query("/api/v1/me/home", { locale: normalizeFeatureLocale(locale) }) }))); },
    async listThemes(options) { const data = unwrap(await adapter.request<ApiEnvelope<unknown>>({ method: "GET", path: query("/api/v1/themes", { ...options, locale: normalizeFeatureLocale(options.locale) }) })); return Array.isArray(data) ? data.map(toPublicTheme) : []; },
    async getTheme(themeId, locale) { return toPublicTheme(unwrap(await adapter.request<ApiEnvelope<unknown>>({ method: "GET", path: query(`/api/v1/themes/${encodeURIComponent(themeId)}`, { locale: normalizeFeatureLocale(locale) }) }))); },
    async setLike(themeId, enabled) { const data = asRecord(unwrap(await adapter.request<ApiEnvelope<unknown>>({ method: "PUT", path: `/api/v1/themes/${encodeURIComponent(themeId)}/like`, body: { enabled } }))); return { enabled: asBoolean(data.enabled), likeCount: typeof data.likeCount === "number" ? data.likeCount : null }; },
    async setBookmark(themeId, enabled) { const data = asRecord(unwrap(await adapter.request<ApiEnvelope<unknown>>({ method: "PUT", path: `/api/v1/themes/${encodeURIComponent(themeId)}/bookmark`, body: { enabled } }))); return { enabled: asBoolean(data.enabled) }; },
    async listBookmarks(locale) { const data = unwrap(await adapter.request<ApiEnvelope<unknown>>({ method: "GET", path: query("/api/v1/themes/bookmarks", { locale: normalizeFeatureLocale(locale) }) })); return Array.isArray(data) ? data.map(toPublicTheme) : []; },
    async listReviews(themeId) { const data = unwrap(await adapter.request<ApiEnvelope<unknown>>({ method: "GET", path: `/api/v1/community/themes/${encodeURIComponent(themeId)}/reviews` })); return Array.isArray(data) ? data.map(toReview) : []; },
    async createReview(themeId, review) { const data = unwrap(await adapter.request<ApiEnvelope<unknown>>({ method: "POST", path: `/api/v1/community/themes/${encodeURIComponent(themeId)}/reviews`, body: review })); return data ? toReview(data) : null; },
  };
}

export function createFetchRequestAdapter(fetcher: typeof fetch = fetch): FeatureRequestAdapter {
  return { async request<T>({ method, path, body }) { const response = await fetcher(path, { method, credentials: "include", headers: body === undefined ? undefined : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }); let parsed: T; try { parsed = await response.json() as T; } catch { parsed = {} as T; } return { status: response.status, body: parsed }; } };
}
