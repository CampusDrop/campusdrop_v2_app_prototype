import type { ApiClient } from "./client";
import { toOutboundLocale, type ApiLocale, type OutboundLocale } from "./locale";
import type { ApiResult } from "./response";

export type ViewerSummary = {
  userId: string;
  displayName: string | null;
  schoolVerified: boolean;
  avatarUrl: string | null;
  xpTotal: number;
  level: number;
  levelTitle: string;
  nextLevelXp: number | null;
};

export type CatalogItem = { code: string; name: string };
export type CouponSummary = {
  availableCount: number;
  usedCount: number;
  expiredCount: number;
  featuredAvailableCoupon: { grantId: string; benefitType: string; benefitValue: number; expiresAt: string | null } | null;
};
export type CompletedTheme = { themeId: string; title: string; image: { imageUrl: string; altText: string }; completedAt: string };
export type MyOverview = {
  viewer: ViewerSummary;
  interests: CatalogItem[];
  hobbies: CatalogItem[];
  completedThemeCount: number;
  completedThemes: CompletedTheme[];
  friendCount: number;
  coupons: CouponSummary;
  artifacts: { artifactId: string; name: string; rarity: string; discoveredAt: string }[];
};
export type MyLevel = {
  xpTotal: number;
  current: { level: number; title: string; minimumXp: number };
  next: { level: number; title: string; minimumXp: number } | null;
  progressXp: number;
  xpToNextLevel: number | null;
  history: { id: string; delta: number; reason: string; referenceType: string | null; referenceId: string | null; createdAt: string }[];
};
export type ArtifactSeason = {
  seasonId: string;
  seasonKey: string;
  title: string;
  startsAt: string;
  endsAt: string;
  themeId: string | null;
  themeTitle: string | null;
  discoveredCount: number;
  artifactCount: number;
  artifacts: { artifactId: string; sortOrder: number; rarity: string; xpReward: number; discovered: boolean; name: string | null; description: string | null; discoveredAt: string | null }[];
};
export type Profile = { displayName: string; bio: string | null; avatarUrl: string | null };
export type LanguageSettings = { appLocale: ApiLocale; gameLocales: ApiLocale[] };
export type NotificationPreferences = {
  dailyExplorationEnabled: boolean;
  expeditionEnabled: boolean;
  communityEnabled: boolean;
  marketingEnabled: boolean;
  updatedAt?: string | null;
};

export type MyRepository = {
  getOverview(locale: OutboundLocale): Promise<ApiResult<MyOverview>>;
  getLevel(locale: OutboundLocale, historyLimit?: number): Promise<ApiResult<MyLevel>>;
  getArtifacts(locale: OutboundLocale, seasonKey?: string): Promise<ApiResult<ArtifactSeason[]>>;
  getProfile(): Promise<ApiResult<Profile>>;
  updateProfile(profile: Profile): Promise<ApiResult<Profile>>;
  getLanguage(): Promise<ApiResult<LanguageSettings>>;
  updateLanguage(settings: LanguageSettings): Promise<ApiResult<LanguageSettings>>;
  getInterests(locale: OutboundLocale): Promise<ApiResult<CatalogItem[]>>;
  updateInterests(codes: string[]): Promise<ApiResult<{ replaced: boolean }>>;
  getHobbies(locale: OutboundLocale): Promise<ApiResult<CatalogItem[]>>;
  updateHobbies(codes: string[]): Promise<ApiResult<{ replaced: boolean }>>;
  getNotificationPreferences(): Promise<ApiResult<NotificationPreferences>>;
  updateNotificationPreferences(preferences: NotificationPreferences): Promise<ApiResult<NotificationPreferences>>;
};

/** MY/profile endpoints only. Authentication stays in the shared ApiClient. */
export function createMyRepository(client: ApiClient): MyRepository {
  const localized = (locale: OutboundLocale) => ({ locale: toOutboundLocale(locale) });
  return {
    getOverview: (locale) => client.request({ path: "/api/v1/me/overview", query: localized(locale) }),
    getLevel: (locale, historyLimit = 30) => client.request({ path: "/api/v1/me/level", query: { ...localized(locale), historyLimit } }),
    getArtifacts: (locale, seasonKey) => client.request({ path: "/api/v1/me/artifacts", query: { ...localized(locale), seasonKey } }),
    getProfile: () => client.request({ path: "/api/v1/me/profile" }),
    updateProfile: (profile) => client.request({ path: "/api/v1/me/profile", method: "PUT", body: profile }),
    getLanguage: () => client.request({ path: "/api/v1/me/language" }),
    updateLanguage: (settings) => client.request({ path: "/api/v1/me/language", method: "PUT", body: settings }),
    getInterests: (locale) => client.request({ path: "/api/v1/me/interests", query: localized(locale) }),
    updateInterests: (codes) => client.request({ path: "/api/v1/me/interests", method: "PUT", body: { codes } }),
    getHobbies: (locale) => client.request({ path: "/api/v1/me/hobbies", query: localized(locale) }),
    updateHobbies: (codes) => client.request({ path: "/api/v1/me/hobbies", method: "PUT", body: { codes } }),
    getNotificationPreferences: () => client.request({ path: "/api/v1/me/notification-preferences" }),
    updateNotificationPreferences: ({ dailyExplorationEnabled, expeditionEnabled, communityEnabled, marketingEnabled }) => client.request({
      path: "/api/v1/me/notification-preferences",
      method: "PUT",
      body: { dailyExplorationEnabled, expeditionEnabled, communityEnabled, marketingEnabled },
    }),
  };
}
