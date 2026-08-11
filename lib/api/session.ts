export type TokenResponse = {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  userId: string;
  schoolVerified: boolean;
};

export type MemorySession = TokenResponse;

/**
 * Browser authentication policy: keep the token pair in module memory only.
 * Do not use localStorage, sessionStorage, IndexedDB, cookies written by
 * JavaScript, URLs, analytics properties, or logs for these values.
 */
export type TokenStore = {
  get: () => MemorySession | null;
  replace: (tokens: TokenResponse) => void;
  clear: () => void;
};

function assertTokenResponse(tokens: TokenResponse) {
  if (!tokens.accessToken || !tokens.refreshToken || !tokens.userId || Number.isNaN(Date.parse(tokens.expiresAt))) {
    throw new Error("Invalid token response.");
  }
}

export function createMemoryTokenStore(): TokenStore {
  let current: MemorySession | null = null;

  return {
    get: () => current,
    replace: (tokens) => {
      assertTokenResponse(tokens);
      current = { ...tokens };
    },
    clear: () => {
      current = null;
    },
  };
}
