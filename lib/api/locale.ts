/** Canonical locales persisted and returned by the CampusDrop API. */
export type ApiLocale = "ko" | "en" | "ja" | "zh-Hans";

/** Accepted only while adapting a legacy UI value into an outbound API request. */
export type OutboundLocale = ApiLocale | "zh";

/**
 * Keeps `zh` from leaking into application state or API response models while
 * retaining compatibility with the backend's temporary inbound alias.
 */
export function toOutboundLocale(locale: OutboundLocale): ApiLocale {
  if (locale === "zh") return "zh-Hans";
  return locale;
}

export function isApiLocale(value: unknown): value is ApiLocale {
  return value === "ko" || value === "en" || value === "ja" || value === "zh-Hans";
}
