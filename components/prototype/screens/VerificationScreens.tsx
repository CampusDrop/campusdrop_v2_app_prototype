"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { authVerificationGuidance, createAuthVerificationRepository } from "@/lib/api/auth-verification";
import { useApiFoundation } from "../ApiFoundationProvider";
import { useDemo } from "../DemoProvider";

export function VerificationChoiceScreen() {
  const router = useRouter();
  const { dataSource } = useApiFoundation();
  return (
    <section className="onboarding-screen"><p className="step-label">필수 2 / 2 · 학교 인증</p><h1>세종대 학생임을<br />확인해 주세요</h1><p className="muted">계정 로그인과 학교 인증을 모두 마쳐야 앱에 입장할 수 있어요.</p><div className="verification-cards"><button onClick={() => router.push("/verification/email")}><span>✉️</span><div><b>학교 이메일로 인증</b><small>@sju.ac.kr 이메일 사용</small></div><i>›</i></button><button disabled={dataSource.mode === "real"} onClick={() => router.push("/verification/image")}><span>🪪</span><div><b>학생 인증 이미지 제출</b><small>{dataSource.mode === "real" ? "현재 서버 API 미구성" : "학생증 또는 재학증명서"}</small></div><i>›</i></button></div><div className="notice-card">{dataSource.mode === "real" ? "학교 이메일 인증은 서버의 요청·확인 절차로만 완료됩니다." : "🔒 학교 인증을 건너뛸 수 없어요. 제출 이미지는 시연에서만 로컬로 처리됩니다."}</div></section>
  );
}

export function EmailVerificationScreen() {
  const router = useRouter();
  const { update, notify } = useDemo();
  const { dataSource, client, tokenStore } = useApiFoundation();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [pending, setPending] = useState<"request" | "confirm" | null>(null);
  const [error, setError] = useState("");
  const devLoginEnabled = dataSource.mode === "demo" && process.env.NEXT_PUBLIC_ENABLE_DEV_LOGIN === "true";
  const auth = useMemo(
    () => createAuthVerificationRepository({ dataSource, client, tokenStore, devLoginEnabled }),
    [client, dataSource, devLoginEnabled, tokenStore],
  );
  const localDemo = dataSource.mode === "demo" && !devLoginEnabled;

  async function requestCode() {
    setError("");
    setPending("request");
    const result = await auth.requestSchoolEmail(email);
    setPending(null);
    if (!result.ok) {
      setError(authVerificationGuidance(result.error));
      return;
    }
    setSent(true);
    notify(result.mode === "demo" ? "시연용 인증 코드를 보냈어요" : "학교 이메일로 인증 코드를 보냈어요");
  }

  async function verify() {
    setError("");
    setPending("confirm");
    const result = await auth.confirmSchoolEmail(code);
    setPending(null);
    if (!result.ok) {
      setError(authVerificationGuidance(result.error));
      return;
    }
    update({ verified: true });
    notify(result.mode === "demo" ? "시연 학교 인증이 완료됐어요" : "학교 인증이 완료됐어요");
    router.push("/profile/setup");
  }
  return (
    <section className="form-screen"><h1>학교 이메일 인증</h1><p className="muted">세종대학교 이메일로 인증 코드를 받아 주세요.</p><label>학교 이메일<div className="inline-input"><input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="student@sju.ac.kr" /><button onClick={requestCode} disabled={!email.includes("@") || pending !== null}>{pending === "request" ? "전송 중…" : "전송"}</button></div></label>{sent && <><label>6자리 인증 코드<input inputMode="numeric" maxLength={6} value={code} onChange={(event) => setCode(event.target.value)} placeholder="000000" /></label>{localDemo && <button className="text-button" onClick={() => setCode("240724")}>시연용 코드 자동 입력: 240724</button>}</>}{error && <div className="notice-card">{error}</div>}<button className="primary bottom-action" disabled={code.length !== 6 || pending !== null} onClick={verify}>{pending === "confirm" ? "확인 중…" : "인증 완료"}</button></section>
  );
}

export function ImageVerificationScreen() {
  const router = useRouter();
  const { update, notify } = useDemo();
  const { dataSource } = useApiFoundation();
  const [selected, setSelected] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  function approve() { update({ verified: true }); notify("학생 인증이 승인됐어요"); router.push("/profile/setup"); }
  if (dataSource.mode === "real") {
    return <section className="form-screen"><h1>학생 인증 이미지</h1><p className="muted">현재 백엔드 계약에는 학생 인증 이미지 제출·심사 API가 없습니다.</p><div className="notice-card">학교 이메일 인증을 완료하면 서버 응답 후에만 다음 단계로 이동합니다.</div><button className="primary bottom-action" onClick={() => router.push("/verification/email")}>학교 이메일 인증으로</button></section>;
  }
  return (
    <section className="form-screen"><h1>학생 인증 이미지</h1><p className="muted">학교명과 이름만 확인하며 실제 파일은 전송되지 않아요.</p><label className="upload-card"><span>{selected ? "✅" : "＋"}</span><b>{selected ? "이미지가 선택됐어요" : "학생증 또는 재학증명서 선택"}</b><input type="file" accept="image/*" onChange={() => setSelected(true)} /></label>{reviewing ? <div className="review-card"><span>◌</span><b>검토 중</b><p>시연에서는 아래 버튼으로 승인 상태를 확인할 수 있어요.</p><button className="primary" onClick={approve}>심사 결과 확인</button></div> : <button className="primary bottom-action" disabled={!selected} onClick={() => setReviewing(true)}>제출하기</button>}</section>
  );
}
