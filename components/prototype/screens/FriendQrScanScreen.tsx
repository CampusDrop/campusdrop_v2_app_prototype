"use client";

import QRCode from "qrcode";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createFriendsApi, friendApiGuidance } from "@/lib/api/friends";
import { usePrototypeDataSource } from "../ApiFoundationProvider";
import { useDemo } from "../DemoProvider";
import { useQrScanner } from "../useQrScanner";

type Phase = "scan" | "found" | "sent" | "share";

export function FriendQrScanScreen() {
  const router = useRouter();
  const { state, update, notify } = useDemo();
  const dataSource = usePrototypeDataSource();
  const friendsApi = useMemo(() => dataSource.mode === "real" ? createFriendsApi(dataSource.client) : null, [dataSource]);
  const [phase, setPhase] = useState<Phase>("scan");
  // The decoded token is deliberately scoped to this mounted screen. Never
  // mirror it into the demo store, a route, analytics, or durable storage.
  const [scannedToken, setScannedToken] = useState("");
  const [ownQrToken, setOwnQrToken] = useState("");
  const [ownQrExpiresAt, setOwnQrExpiresAt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { videoRef, status, start, stop } = useQrScanner((token) => {
    setFailure("");
    setScannedToken(token);
    setPhase("found");
  });

  useEffect(() => {
    if (phase !== "share" || !ownQrToken || !canvasRef.current) return;
    const canvas = canvasRef.current;
    void QRCode.toCanvas(canvas, ownQrToken, { errorCorrectionLevel: "M", margin: 1, width: 280 }).catch(() => {});
    return () => canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
  }, [ownQrToken, phase]);

  useEffect(() => {
    if (!ownQrToken || !ownQrExpiresAt) return;
    const delay = Math.max(0, Date.parse(ownQrExpiresAt) - Date.now());
    const timeout = window.setTimeout(() => {
      setOwnQrToken("");
      setOwnQrExpiresAt("");
      setPhase((current) => current === "share" ? "scan" : current);
    }, delay);
    return () => window.clearTimeout(timeout);
  }, [ownQrExpiresAt, ownQrToken]);

  function resetScan() {
    stop();
    setScannedToken("");
    setOwnQrToken("");
    setOwnQrExpiresAt("");
    setFailure("");
    setPhase("scan");
  }

  function showDemoProfile() {
    stop();
    setPhase("found");
  }

  async function issueMyQr() {
    if (!friendsApi) return;
    setSubmitting(true);
    setFailure("");
    const result = await friendsApi.issueQr();
    setSubmitting(false);
    if (!result.ok) {
      setFailure(friendApiGuidance(result.error));
      return;
    }
    setOwnQrToken(result.data.token);
    setOwnQrExpiresAt(result.data.expiresAt);
    setPhase("share");
  }

  async function addFriend() {
    if (dataSource.mode === "demo") {
      update({ friends: [...new Set([...state.friends, "미로냥"])] });
      notify("QR 친구 추가가 완료됐어요");
      setScannedToken("");
      setPhase("sent");
      return;
    }

    if (!friendsApi || !scannedToken) return;
    setSubmitting(true);
    setFailure("");
    const result = await friendsApi.confirmQr(scannedToken);
    // A decoded QR token is single-use input and must not survive completion,
    // including a failed confirmation attempt.
    setScannedToken("");
    setOwnQrToken("");
    setOwnQrExpiresAt("");
    setSubmitting(false);
    if (result.ok) {
      setPhase("sent");
      return;
    }
    setFailure(friendApiGuidance(result.error));
    setPhase("scan");
  }

  if (phase === "found") return (
    <div className="screen qr-result-screen">
      <div className="qr-success-mark">✓</div>
      <p className="eyebrow">QR DETECTED</p>
      <h1>{dataSource.mode === "demo" ? "친구를 찾았어요" : "친구 QR을 인식했어요"}</h1>
      {dataSource.mode === "demo" ? <article className="qr-profile-card"><span>🐈</span><div><h2>미로냥</h2><p>세종대학교 인증 · 완료 테마 4개</p></div></article> : <p className="qr-code-note">확인하면 즉시 서로 친구가 돼요.</p>}
      <div className="qr-actions"><button className="primary" disabled={submitting} onClick={() => void addFriend()}>{submitting ? "친구를 추가하는 중…" : "이 친구 추가하기"}</button><button className="secondary" disabled={submitting} onClick={resetScan}>다시 스캔</button></div>
    </div>
  );

  if (phase === "sent") return (
    <div className="center-screen qr-complete-screen">
      <div className="qr-success-mark">✓</div><h1>친구가 추가됐어요!</h1><p>{dataSource.mode === "demo" ? "미로냥과 함께 새로운 캠퍼스 탐험을 시작해 보세요." : "새 친구와 함께 새로운 캠퍼스 탐험을 시작해 보세요."}</p>
      <button className="primary" onClick={() => router.push("/friends")}>친구 목록 보기</button>
    </div>
  );

  if (phase === "share") return (
    <div className="screen qr-result-screen">
      <p className="eyebrow">MY FRIEND QR</p>
      <h1>내 QR을 스캔해 주세요</h1>
      <canvas ref={canvasRef} aria-label="5분 동안 유효한 내 친구 QR" />
      <p className="qr-code-note">이 QR은 한 번만 사용할 수 있어요. {ownQrExpiresAt ? "5분 안에 친구의 카메라로 스캔해 주세요." : ""}</p>
      <div className="qr-actions"><button className="primary" disabled={submitting} onClick={() => void issueMyQr()}>{submitting ? "새 QR을 만드는 중…" : "새 QR 만들기"}</button><button className="secondary" onClick={resetScan}>스캔으로 돌아가기</button></div>
    </div>
  );

  const statusText = status === "scanning" ? "QR을 찾고 있어요" : status === "starting" ? "카메라를 여는 중이에요" : status === "denied" ? "카메라 권한이 거부되었어요. 브라우저 설정에서 카메라를 허용한 뒤 다시 시도해 주세요." : status === "unsupported" ? "이 브라우저는 자동 QR 인식을 지원하지 않아요" : "카메라를 켜고 QR을 맞춰 주세요";
  return (
    <div className="screen qr-scan-screen">
      <div className="qr-intro"><p className="eyebrow">ADD FRIEND</p><h1>친구의 QR을<br />스캔해 주세요</h1><p>QR을 인식한 뒤 확인하면 바로 친구로 추가돼요.</p></div>
      <div className="qr-camera" data-active={status === "scanning" || status === "unsupported"}>
        <video ref={videoRef} muted playsInline aria-label="QR 스캔 카메라" />
        <div className="qr-camera-placeholder">▦</div><div className="qr-frame"><i /></div>
      </div>
      <p className="qr-status"><span data-live={status === "scanning"} />{statusText}</p>
      {failure && <div className="error-card">{failure}</div>}
      <div className="qr-actions"><button className="primary" onClick={() => void start()}>{status === "denied" ? "카메라 권한 다시 요청" : "카메라로 QR 스캔"}</button>{dataSource.mode === "real" && <button className="secondary" disabled={submitting} onClick={() => void issueMyQr()}>{submitting ? "내 QR을 만드는 중…" : "내 QR 만들기"}</button>}{dataSource.mode === "demo" && <button className="secondary" onClick={showDemoProfile}>시연용 QR 인식</button>}</div>
      <small className="qr-privacy">카메라 영상은 저장하거나 전송하지 않으며, 인식한 QR 토큰은 친구 추가가 끝나는 즉시 삭제돼요.</small>
    </div>
  );
}
