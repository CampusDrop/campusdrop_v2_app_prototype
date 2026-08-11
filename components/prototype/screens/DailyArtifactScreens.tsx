"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useDemo } from "../DemoProvider";
import { usePrototypeDataSource } from "../ApiFoundationProvider";
import { DailyRewardsApiError, dailyRewardsRepository, type DailyExploration } from "@/lib/prototype/daily-rewards/repository";

function productionLocale(language: ReturnType<typeof useDemo>["state"]["language"]) {
  return language === "zh" ? "zh-Hans" : language;
}

function eventKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

function errorMessage(error: unknown) {
  const status = error instanceof DailyRewardsApiError ? error.status : 0;
  if (status === 401) return "로그인이 필요해요. 다시 로그인한 뒤 탐사를 계속해 주세요.";
  if (status === 403) return "학교 인증을 완료한 뒤 이용할 수 있어요.";
  if (status === 409) return "현재 진행 상태가 변경되었어요. 최신 상태를 다시 확인해 주세요.";
  if (status === 410) return "더 이상 지원되지 않는 탐사 방식이에요. 앱을 최신 상태로 다시 시도해 주세요.";
  if (status === 422) return "요청을 처리할 수 없어요. 잠시 후 다시 시도해 주세요.";
  return "연결을 확인한 뒤 다시 시도해 주세요.";
}

function VerifiedActionNotice({ message }: { message: string | null }) {
  const router = useRouter();
  if (!message) return null;
  return <div className="notice-card"><p>{message}</p>{message.includes("로그인") && <button className="text-button" onClick={() => router.push("/auth")}>로그인하기</button>}{message.includes("학교 인증") && <button className="text-button" onClick={() => router.push("/verification")}>학교 인증하기</button>}</div>;
}

function DemoDailyPlaceholder() {
  return <div className="center-screen"><span className="empty-icon">⌖</span><h1>탐사 시연은 제공하지 않아요</h1><p>장소, 단서, 정답과 보상은 서버에서 확인된 탐사에서만 표시됩니다.</p></div>;
}

function currentTarget(exploration: DailyExploration | null) {
  if (!exploration) return null;
  return exploration.targets.find((target) => target.targetOrder === exploration.currentTargetOrder)
    ?? exploration.targets.find((target) => !target.userRun.discovered)
    ?? null;
}

function useProductionExploration() {
  const { state } = useDemo();
  const [exploration, setExploration] = useState<DailyExploration | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const next = await dailyRewardsRepository.getDailyExploration(productionLocale(state.language));
      setExploration(next);
      setMessage(null);
      return next;
    } catch (error) {
      setMessage(errorMessage(error));
      return null;
    } finally {
      setLoading(false);
    }
  }, [state.language]);

  useEffect(() => {
    const request = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(request);
  }, [refresh]);
  return { exploration, loading, message, setMessage, refresh };
}

export function DailyArtifactHomeScreen() {
  const dataSource = usePrototypeDataSource();
  return dataSource.mode === "real" ? <ProductionDailyArtifactHomeScreen /> : <DemoDailyPlaceholder />;
}

function ProductionDailyArtifactHomeScreen() {
  const router = useRouter();
  const { exploration, loading, message, refresh } = useProductionExploration();
  const target = currentTarget(exploration);
  const serverHasArrived = target?.validation.arrivalVerified === true;

  if (loading) return <div className="center-screen"><p>오늘의 탐사를 안전하게 불러오는 중이에요.</p></div>;
  if (!exploration) return <div className="center-screen"><span className="empty-icon">○</span><h1>오늘 진행할 탐사가 없어요</h1><VerifiedActionNotice message={message} /><button className="secondary" onClick={() => void refresh()}>다시 확인</button></div>;
  return <div className="screen daily-screen">
    <section className="daily-hero"><div><p className="eyebrow">TODAY&apos;S EXPLORATION</p><h1>{exploration.artifactName}</h1><p>{target?.userRun.discovered ? "오늘의 발견 기록을 확인할 수 있어요." : "도착 인증이 완료되면 다음 안내가 열립니다."}</p></div></section>
    <section className="daily-route-card"><div><span>{target?.userRun.discovered ? "✓" : "▣"}</span><p><small>{target?.userRun.discovered ? "발견 완료" : "현재 탐사"}</small><b>{serverHasArrived ? target?.placeName ?? "현장 도착 확인됨" : "도착 인증이 필요해요"}</b></p></div><button className="primary" onClick={() => router.push(target?.userRun.discovered ? "/daily/result" : serverHasArrived ? "/daily/quiz" : "/daily/hunt")}>{target?.userRun.discovered ? "발견 기록" : serverHasArrived ? "현장 퀴즈" : "탐사 시작"}</button></section>
    <VerifiedActionNotice message={message} />
  </div>;
}

export function DailyArtifactHuntScreen() {
  const dataSource = usePrototypeDataSource();
  return dataSource.mode === "real" ? <ProductionDailyArtifactHuntScreen /> : <DemoDailyPlaceholder />;
}

function readCurrentLocation() {
  return new Promise<{ latitude: number; longitude: number; accuracyMeters: number }>((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error("location unavailable")); return; }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude, accuracyMeters: position.coords.accuracy }),
      reject,
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
    );
  });
}

function ProductionDailyArtifactHuntScreen() {
  const router = useRouter();
  const { exploration, loading, message, setMessage, refresh } = useProductionExploration();
  const [checking, setChecking] = useState(false);
  const target = currentTarget(exploration);

  async function verifyArrival() {
    if (!exploration || !target) return;
    setChecking(true);
    try {
      let runId = target.userRun.runId;
      if (!runId) {
        await dailyRewardsRepository.startDailyRun(exploration.eventId, eventKey());
        const refreshed = await refresh();
        runId = currentTarget(refreshed)?.userRun.runId ?? null;
      }
      if (!runId) throw new DailyRewardsApiError(409);
      await dailyRewardsRepository.verifyArrival(runId, await readCurrentLocation(), eventKey());
      const refreshed = await refresh();
      if (currentTarget(refreshed)?.validation.arrivalVerified) router.replace("/daily/quiz");
      else setMessage("아직 도착이 확인되지 않았어요. 현장에서 다시 시도해 주세요.");
    } catch (error) {
      const geolocationError = typeof error === "object" && error !== null && "code" in error;
      setMessage(geolocationError ? "위치 권한을 허용한 뒤 다시 시도해 주세요." : errorMessage(error));
    } finally {
      setChecking(false);
    }
  }

  if (loading) return <div className="center-screen"><p>탐사 상태를 확인하는 중이에요.</p></div>;
  if (!target) return <div className="center-screen"><h1>진행할 탐사가 없어요</h1><VerifiedActionNotice message={message} /></div>;
  if (target.validation.arrivalVerified) { router.replace("/daily/quiz"); return null; }
  return <div className="daily-hunt"><div className="daily-map"><i className="search-ring" /><span className="explorer-pin">D</span><span className="mystery-pin">?</span></div><section className="daily-hunt-panel"><p className="mission-kicker">ARRIVAL VERIFICATION</p><h1>현재 위치를 확인해 주세요</h1><p>정확한 목적지, 단서 및 퀴즈는 서버가 도착을 승인한 뒤에만 표시됩니다.</p><button className="primary full-button" disabled={checking} onClick={() => void verifyArrival()}>{checking ? "현재 위치를 확인하는 중…" : "현재 위치로 도착 인증"}</button><VerifiedActionNotice message={message} /></section></div>;
}

export function DailyArtifactQuizScreen() {
  const dataSource = usePrototypeDataSource();
  return dataSource.mode === "real" ? <ProductionDailyArtifactQuizScreen /> : <DemoDailyPlaceholder />;
}

function ProductionDailyArtifactQuizScreen() {
  const router = useRouter();
  const { exploration, loading, message, setMessage, refresh } = useProductionExploration();
  const [optionId, setOptionId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const target = currentTarget(exploration);

  async function submit() {
    if (!target?.userRun.runId || !optionId) return;
    setSubmitting(true);
    try {
      await dailyRewardsRepository.submitQuiz(target.userRun.runId, optionId, eventKey());
      const afterQuiz = await refresh();
      const verifiedTarget = currentTarget(afterQuiz);
      if (!verifiedTarget?.validation.quizPassed || !verifiedTarget.userRun.runId) { setMessage("답안을 확인할 수 없어요. 현장 안내를 다시 확인해 주세요."); return; }
      await dailyRewardsRepository.discover(verifiedTarget.userRun.runId, eventKey());
      await refresh();
      router.replace("/daily/result");
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="center-screen"><p>현장 퀴즈를 확인하는 중이에요.</p></div>;
  if (!target?.validation.arrivalVerified) return <div className="center-screen"><h1>도착 인증 후 퀴즈를 풀 수 있어요</h1><button className="primary" onClick={() => router.replace("/daily/hunt")}>도착 인증하기</button><VerifiedActionNotice message={message} /></div>;
  if (!target.quizPrompt || target.quizOptions.length === 0) return <div className="center-screen"><h1>퀴즈를 준비하는 중이에요</h1><button className="secondary" onClick={() => void refresh()}>다시 확인</button><VerifiedActionNotice message={message} /></div>;
  return <section className="daily-quiz"><div className="locked-chest"><i /><span>▣</span></div><p className="mission-kicker">FIELD QUIZ</p><h1>현장 퀴즈</h1><blockquote>{target.quizPrompt}</blockquote><div className="quiz-choice-grid">{[...target.quizOptions].sort((a, b) => a.order - b.order).map((option) => <button key={option.id} data-selected={optionId === option.id} onClick={() => setOptionId(option.id)}>{option.label}</button>)}</div><button className="primary full-button" disabled={!optionId || submitting} onClick={() => void submit()}>{submitting ? "답안을 확인하는 중…" : "답안 제출"}</button><VerifiedActionNotice message={message} /></section>;
}

export function DailyArtifactResultScreen() {
  const dataSource = usePrototypeDataSource();
  return dataSource.mode === "real" ? <ProductionDailyArtifactResultScreen /> : <DemoDailyPlaceholder />;
}

function ProductionDailyArtifactResultScreen() {
  const router = useRouter();
  const { exploration, loading, message, refresh } = useProductionExploration();
  const discovered = exploration?.targets.find((target) => target.userRun.discovered) ?? null;
  if (loading) return <div className="center-screen"><p>발견 기록을 불러오는 중이에요.</p></div>;
  if (!discovered) return <div className="center-screen"><span className="empty-icon">?</span><h1>아직 확인된 발견 기록이 없어요</h1><button className="primary" onClick={() => router.replace("/daily")}>오늘의 탐사</button><VerifiedActionNotice message={message} /></div>;
  return <div className="artifact-result"><div className="artifact-rays" aria-hidden="true" /><p className="eyebrow">SERVER-VERIFIED DISCOVERY</p><div className="artifact-emblem"><span>◆</span></div><h1>{discovered.artifactName}</h1><p>서버에서 발견을 확인했어요.</p><div className="artifact-result-meta"><span>오늘의 탐사 기록</span><b>＋{discovered.xpReward} XP</b></div><div className="result-actions"><button className="primary" onClick={() => router.push("/daily")}>오늘의 탐사로</button><button className="text-button" onClick={() => void refresh()}>기록 새로고침</button></div></div>;
}

export function ArtifactCollectionScreen() {
  return <div className="center-screen"><span className="empty-icon">▦</span><h1>유물 도감을 안전하게 준비 중이에요</h1><p>발견한 유물은 서버에서 확인된 기록만 표시합니다.</p></div>;
}
