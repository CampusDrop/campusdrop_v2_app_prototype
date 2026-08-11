import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const projectRoot = fileURLToPath(new URL("./", import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot, "");
  const kakaoMapsAppKey =
    process.env.NEXT_PUBLIC_KAKAO_MAP_APP_KEY ??
    env.NEXT_PUBLIC_KAKAO_MAP_APP_KEY ??
    "";
  const apiMode = process.env.NEXT_PUBLIC_API_MODE ?? env.NEXT_PUBLIC_API_MODE ?? "demo";
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? env.NEXT_PUBLIC_API_BASE_URL ?? "";

  return {
    root: fileURLToPath(new URL("./github-pages", import.meta.url)),
    base: "/campusdrop_v2_app_prototype/",
    publicDir: fileURLToPath(new URL("./public", import.meta.url)),
    define: {
      "process.env.NEXT_PUBLIC_KAKAO_MAP_APP_KEY": JSON.stringify(kakaoMapsAppKey),
      "process.env.NEXT_PUBLIC_API_MODE": JSON.stringify(apiMode),
      "process.env.NEXT_PUBLIC_API_BASE_URL": JSON.stringify(apiBaseUrl),
    },
    plugins: [react()],
    resolve: {
      alias: {
        "@": projectRoot,
        "next/image": fileURLToPath(new URL("./components/prototype/pagesImage.tsx", import.meta.url)),
        "next/navigation": fileURLToPath(new URL("./components/prototype/pagesNavigation.ts", import.meta.url)),
      },
    },
    build: {
      outDir: fileURLToPath(new URL("./gh-pages", import.meta.url)),
      emptyOutDir: true,
    },
  };
});
