export type ApiMode = "demo" | "real";

export type ApiConfig = {
  mode: ApiMode;
  baseUrl: string | null;
};

function publicBuildEnvironment(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_API_MODE: process.env.NEXT_PUBLIC_API_MODE,
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
  };
}

function normalizeBaseUrl(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;

  const url = new URL(trimmed);
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL must not include credentials, query parameters, or fragments.");
  }

  return url.toString().replace(/\/$/, "");
}

/**
 * Reads only public build configuration. Authentication material is never read
 * from environment variables in the browser.
 */
export function getApiConfig(values: Record<string, string | undefined> = publicBuildEnvironment()): ApiConfig {
  const mode = values.NEXT_PUBLIC_API_MODE === "real" ? "real" : "demo";
  const baseUrl = normalizeBaseUrl(values.NEXT_PUBLIC_API_BASE_URL);

  if (mode === "real" && !baseUrl) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL is required when NEXT_PUBLIC_API_MODE=real.");
  }

  return { mode, baseUrl };
}
