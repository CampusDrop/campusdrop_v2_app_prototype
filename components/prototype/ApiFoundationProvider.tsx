"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { createApiClient, type ApiClient } from "@/lib/api/client";
import { getApiConfig } from "@/lib/api/config";
import { createPrototypeDataSource, type PrototypeDataSource } from "@/lib/api/data-source";
import { createMemoryTokenStore, type TokenStore } from "@/lib/api/session";
import { setDailyRewardsTransport } from "@/lib/prototype/daily-rewards/repository";

type ApiFoundationContextValue = {
  dataSource: PrototypeDataSource;
  tokenStore: TokenStore;
  client: ApiClient;
};

const ApiFoundationContext = createContext<ApiFoundationContextValue | null>(null);

export function ApiFoundationProvider({ children }: { children: ReactNode }) {
  const [value] = useState<ApiFoundationContextValue>(() => {
    const config = getApiConfig();
    const tokenStore = createMemoryTokenStore();
    const client = createApiClient(config, tokenStore);
    setDailyRewardsTransport(client);
    return { dataSource: createPrototypeDataSource(config.mode, client), tokenStore, client };
  });

  return <ApiFoundationContext.Provider value={value}>{children}</ApiFoundationContext.Provider>;
}

export function usePrototypeDataSource() {
  const context = useContext(ApiFoundationContext);
  if (!context) throw new Error("usePrototypeDataSource must be used inside ApiFoundationProvider.");
  return context.dataSource;
}

export function useMemoryTokenStore() {
  const context = useContext(ApiFoundationContext);
  if (!context) throw new Error("useMemoryTokenStore must be used inside ApiFoundationProvider.");
  return context.tokenStore;
}

/** Shared API foundation for narrowly-scoped endpoint repositories. */
export function useApiFoundation() {
  const context = useContext(ApiFoundationContext);
  if (!context) throw new Error("useApiFoundation must be used inside ApiFoundationProvider.");
  return context;
}
