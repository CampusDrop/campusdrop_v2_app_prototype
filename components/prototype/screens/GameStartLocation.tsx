"use client";

import { useRouter } from "next/navigation";

/** The server-authoritative game-session UX is not implemented in this prototype. */
export function GameUnavailableScreen() {
  const router = useRouter();
  return <div className="center-screen"><span className="empty-icon">⌖</span><h1>게임을 아직 시작할 수 없어요</h1><p>실서비스 게임은 서버에서 확인된 세션과 명령으로만 진행됩니다.</p><button className="primary" onClick={() => router.replace("/home")}>홈으로</button></div>;
}

export const GameReadyScreen = GameUnavailableScreen;
export const LocationMissionScreen = GameUnavailableScreen;
