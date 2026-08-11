"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createMyRepository, type LanguageSettings, type NotificationPreferences } from "@/lib/api/my";
import type { ApiFailure } from "@/lib/api/response";
import { languageOptions } from "@/lib/prototype/i18n";
import type { DemoView } from "@/lib/prototype/types";
import { usePrototypeDataSource } from "../ApiFoundationProvider";
import { useDemo } from "../DemoProvider";
import { Modal } from "../ui";

function useMyRepository() {
  const source = usePrototypeDataSource();
  return useMemo(() => source.mode === "real" ? createMyRepository(source.client) : null, [source]);
}

function routeForFailure(failure: ApiFailure, router: ReturnType<typeof useRouter>) {
  if (failure.kind === "AUTHENTICATION_REQUIRED") router.push("/auth");
  if (failure.kind === "VERIFICATION_REQUIRED") router.push("/verification");
}

export function SettingsScreen() {
  const router = useRouter();
  const repository = useMyRepository();
  const { state, update, reset, notify } = useDemo();
  const [language, setLanguage] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [demo, setDemo] = useState(false);
  const [settings, setSettings] = useState<LanguageSettings | null>(null);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const handleFailure = useCallback((next: ApiFailure) => {
    setFailure(next);
    routeForFailure(next, router);
  }, [router]);

  useEffect(() => {
    if (!repository) return;
    void Promise.all([repository.getLanguage(), repository.getNotificationPreferences()]).then(([languageResult, preferencesResult]) => {
      if (languageResult.ok) setSettings(languageResult.data); else handleFailure(languageResult.error);
      if (preferencesResult.ok) setPreferences(preferencesResult.data); else handleFailure(preferencesResult.error);
    });
  }, [handleFailure, repository]);

  const activeLanguage = repository ? settings?.appLocale : state.language;
  const activeLabel = languageOptions.find((item) => item.id === activeLanguage || (item.id === "zh" && activeLanguage === "zh-Hans"))?.label ?? "불러오는 중";
  const menu = [["언어", () => setLanguage(true), activeLabel], ["알림", () => setNotifications(true), "›"], ["위치·카메라 권한", () => notify("기기 설정에서 관리하는 권한입니다"), "기기 설정"], ["이용약관", () => notify("이용약관은 준비 중입니다"), "›"], ["개인정보처리방침", () => notify("개인정보처리방침은 준비 중입니다"), "›"], ["고객지원", () => notify("고객지원은 준비 중입니다"), "›"]] as const;
  return <div className="screen settings-screen"><div className="settings-group">{menu.map(([label, onClick, value]) => <button key={label} onClick={onClick}><b>{label}</b><span>{value}</span></button>)}</div>{failure?.kind === "VALIDATION" && <p className="muted">저장할 수 없어요. 입력 내용을 확인해 주세요.</p>}{!repository && <><h2>데모 모드</h2><div className="settings-group demo-group"><button onClick={() => setDemo(true)}><b>상태 전환</b><span>{state.demoView}</span></button><button onClick={() => { update({ license: !state.license }); notify("라이선스 상태를 전환했어요"); }}><b>라이선스 보유 상태</b><span>{state.license ? "보유" : "없음"}</span></button><button className="danger-text" onClick={() => { reset(); router.push("/"); }}><b>데모 초기화</b><span>처음으로</span></button></div></>}<button className="text-button full-button" onClick={() => router.push("/")}>로그아웃</button>{language && <LanguageModal initial={settings} demoLanguage={state.language} repository={repository} onClose={() => setLanguage(false)} onSaved={(next) => { setSettings(next); setLanguage(false); }} onDemoSaved={(locale) => { update({ language: locale }); setLanguage(false); }} onFailure={handleFailure} />}{notifications && <NotificationsModal preferences={preferences} repository={repository} onClose={() => setNotifications(false)} onSaved={(next) => { setPreferences(next); setNotifications(false); }} onFailure={handleFailure} />}{demo && <DemoStateModal onClose={() => setDemo(false)} />}</div>;
}

function LanguageModal({ initial, demoLanguage, repository, onClose, onSaved, onDemoSaved, onFailure }: { initial: LanguageSettings | null; demoLanguage: "ko" | "en" | "zh" | "ja"; repository: ReturnType<typeof useMyRepository>; onClose: () => void; onSaved: (value: LanguageSettings) => void; onDemoSaved: (value: "ko" | "en" | "zh" | "ja") => void; onFailure: (failure: ApiFailure) => void }) {
  const [saving, setSaving] = useState(false);
  async function choose(locale: "ko" | "en" | "zh" | "ja") {
    if (!repository) { onDemoSaved(locale); return; }
    setSaving(true);
    const canonical = locale === "zh" ? "zh-Hans" : locale;
    const gameLocales = Array.from(new Set([...(initial?.gameLocales ?? []), canonical])) as LanguageSettings["gameLocales"];
    const result = await repository.updateLanguage({ appLocale: canonical, gameLocales });
    setSaving(false);
    if (result.ok) onSaved(result.data); else onFailure(result.error);
  }
  return <Modal title="언어 선택" onClose={onClose}><div className="menu-list">{languageOptions.map((item) => <button key={item.id} disabled={saving} onClick={() => choose(item.id)}>{item.label}<span>{(initial?.appLocale === (item.id === "zh" ? "zh-Hans" : item.id) || (!repository && demoLanguage === item.id)) ? "✓" : ""}</span></button>)}</div></Modal>;
}

function NotificationsModal({ preferences, repository, onClose, onSaved, onFailure }: { preferences: NotificationPreferences | null; repository: ReturnType<typeof useMyRepository>; onClose: () => void; onSaved: (value: NotificationPreferences) => void; onFailure: (failure: ApiFailure) => void }) {
  const demoDefaults: NotificationPreferences = { dailyExplorationEnabled: true, expeditionEnabled: true, communityEnabled: true, marketingEnabled: false };
  const [current, setCurrent] = useState(preferences ?? demoDefaults);
  const [saving, setSaving] = useState(false);
  async function toggle(key: keyof Omit<NotificationPreferences, "updatedAt">) {
    const next = { ...current, [key]: !current[key] };
    setCurrent(next);
    if (!repository) { onSaved(next); return; }
    setSaving(true);
    const result = await repository.updateNotificationPreferences(next);
    setSaving(false);
    if (result.ok) onSaved(result.data); else { setCurrent(current); onFailure(result.error); }
  }
  const rows: [keyof Omit<NotificationPreferences, "updatedAt">, string][] = [["dailyExplorationEnabled", "일일 탐사"], ["expeditionEnabled", "탐험대"], ["communityEnabled", "커뮤니티"], ["marketingEnabled", "마케팅"]];
  return <Modal title="알림 설정" onClose={onClose}><p className="muted">수신 종류는 서버에 저장됩니다. 푸시·위치·카메라 OS 권한은 기기 설정에서 관리하세요.</p><div className="settings-group">{rows.map(([key, label]) => <button key={key} disabled={saving} onClick={() => toggle(key)}><b>{label}</b><span>{current[key] ? "켜짐" : "꺼짐"}</span></button>)}</div></Modal>;
}

function DemoStateModal({ onClose }: { onClose: () => void }) {
  const { state, update } = useDemo();
  const states: [DemoView, string][] = [["normal", "정상 데이터"], ["loading", "로딩"], ["empty", "빈 상태"], ["error", "일시적 오류"], ["offline", "연결 끊김"], ["denied", "접근 권한 없음"]];
  return <Modal title="발표용 상태 전환" onClose={onClose}><div className="menu-list">{states.map(([id, label]) => <button key={id} onClick={() => { update({ demoView: id }); onClose(); }}>{label}<span>{state.demoView === id ? "✓" : ""}</span></button>)}</div></Modal>;
}

export function ReportScreen() {
  const router = useRouter();
  const [submitted, setSubmitted] = useState(false);
  if (submitted) return <div className="center-screen"><span className="success-icon">✓</span><h1>신고가 접수됐어요</h1><p>검토 결과는 알림으로 안내됩니다.</p><button className="primary" onClick={() => router.back()}>돌아가기</button></div>;
  return <section className="form-screen"><div className="emergency-notice">긴급 상황은 교내 안전센터 또는 112에 직접 연락해 주세요.</div><label>신고 대상<input value="금요일 열쇠 원정대 · 미로냥" readOnly /></label><label>신고 사유<select defaultValue=""><option value="" disabled>사유를 선택해 주세요</option><option>부적절한 언행</option><option>노쇼 또는 지각</option><option>안전 수칙 위반</option><option>기타</option></select></label><label>상세 설명<textarea rows={5} placeholder="상황을 구체적으로 설명해 주세요" /></label><label className="check-row"><input type="checkbox" /> 이 사용자를 함께 차단합니다</label><button className="primary bottom-action" onClick={() => setSubmitted(true)}>신고 제출</button></section>;
}
