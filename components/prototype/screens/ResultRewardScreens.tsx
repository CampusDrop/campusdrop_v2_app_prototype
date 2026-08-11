"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { restorationArtifact } from "@/lib/prototype/artifacts";
import { useDemo } from "../DemoProvider";
import { usePrototypeDataSource } from "../ApiFoundationProvider";
import { Modal, Progress, StateGate, Tag } from "../ui";
import {
  DailyRewardsApiError,
  dailyRewardsRepository,
  getPendingCouponRedemptionIntent,
  getSelectedCouponGrantId,
  setPendingCouponRedemptionIntent,
  setSelectedCouponGrantId,
  type CouponGrant,
  type CouponPinDetail,
  type CouponRedemptionIntent,
} from "@/lib/prototype/daily-rewards/repository";

function DemoResultScreen() {
  const router = useRouter();
  const { state } = useDemo();
  const hasRestorationArtifact = state.artifactIds.includes(restorationArtifact.id);
  const changedEnding = state.mainThemeRuns >= 2 && hasRestorationArtifact;
  const replay = state.mainThemeRuns >= 2;
  return (
    <div className={`result-screen ${changedEnding ? "changed-ending" : ""}`}>
      <div className="confetti" aria-hidden="true">✦ · ✧ · ✦ · ✧</div>
      <div className="result-emblem">{changedEnding ? "🗝️" : "🏆"}</div>
      <p className="eyebrow">MISSION COMPLETE</p>
      <h1>사라진 총장의<br />열쇠를 찾았어요!</h1>
      <p>{changedEnding ? "문이 닫히기 직전, 처음에는 없던 희미한 빛이 복도 끝에서 번졌습니다." : "팀과 함께 모든 미션을 해결했습니다."}</p>
      {changedEnding && <section className="ending-epilogue"><small>EPILOGUE</small><b>열리지 않았던 문</b><p>총장실 책장 뒤에서 작은 문 하나가 모습을 드러냈어요. 안쪽에는 누군가 다음 탐사원을 기다린 듯, 오래된 기록 한 장이 놓여 있었습니다.</p><i>“열쇠는 하나가 아니었다.”</i></section>}
      <div className="result-stats"><div><small>소요시간</small><b>47:38</b></div><div><small>사용 힌트</small><b>1개</b></div><div><small>팀 순위</small><b>상위 18%</b></div></div>
      <section className="xp-card"><div><span>Lv.{state.level}</span><p><small>{replay ? "재탐사 완료" : "레벨 업!"}</small><b>＋{replay ? 120 : 440} XP</b></p></div><Progress value={state.xp} max={1600} /></section>
      <div className="team-photo"><span>🐈</span><span>🐻</span><span>🫘</span><span>🧭</span><p>금요일 열쇠 원정대</p></div>
      <div className="result-actions"><button className="primary" onClick={() => router.push("/rewards/cafe10")}>10% 할인 쿠폰 확인</button><button className="secondary" onClick={() => router.push("/themes/missing-key/reviews/new")}>방탈출 리뷰 남기기</button><button className="secondary" onClick={() => router.push("/community/themes/missing-key")}>완료자 비밀방 입장</button><button className="text-button" onClick={() => router.push("/friends/scan")}>팀원 QR로 친구 추가</button><button className="text-button" onClick={() => router.push("/home")}>홈으로</button></div>
    </div>
  );
}

function DemoRewardListScreen() {
  const [tab, setTab] = useState("사용 가능");
  const { state } = useDemo();
  return <div className="screen"><div className="wide-tabs">{["사용 가능", "사용 완료", "만료"].map((item) => <button key={item} data-active={tab === item} onClick={() => setTab(item)}>{item}</button>)}</div><StateGate empty="표시할 쿠폰이 없어요"><div className="coupon-list">{((tab === "사용 가능" && state.coupon === "available") || (tab === "사용 완료" && state.coupon === "used")) ? <CouponCard status={state.coupon} /> : <div className="state-card"><b>🎟️</b><h3>{tab} 쿠폰이 없어요</h3><p>테마를 완료하면 새로운 혜택을 받을 수 있어요.</p></div>}</div></StateGate></div>;
}

function CouponCard({ status }: { status: string }) {
  const router = useRouter();
  return <button className="coupon-card" onClick={() => router.push("/rewards/cafe10")}><div><Tag tone="brand">{status === "used" ? "사용 완료" : "오늘만"}</Tag><h2>제주몰빵<br />전 메뉴 10% 할인</h2><p>7월 24일 23:59까지</p></div><span>10<small>%</small></span></button>;
}

function DemoRewardDetailScreen() {
  const router = useRouter();
  const { state, update, notify } = useDemo();
  const [qr, setQr] = useState(false);
  function completeUse() {
    update({ coupon: "used" });
    notify("쿠폰 사용이 완료됐어요");
    setQr(false);
    router.push("/rewards");
  }
  return <div className="coupon-detail"><div className="coupon-ticket"><p className="eyebrow">CAMPUSDROP REWARD</p><span>10%</span><h1>제주몰빵<br />전 메뉴 할인</h1><p>오늘 23:59까지 · 남은 시간 05:21:08</p></div><section className="detail-body"><h2>사용 안내</h2><div className="info-list"><div><span>🏪</span><p><small>사용 매장</small><b>제주몰빵 세종대점</b></p></div><div><span>✓</span><p><small>사용 조건</small><b>1인 1회 · 다른 할인과 중복 불가</b></p></div></div><div className="notice-card">직원 앞에서 사용 버튼을 누르면 확인용 QR 코드가 바로 열려요.</div></section><div className="sticky-actions single"><button className="primary" disabled={state.coupon === "used"} onClick={() => setQr(true)}>{state.coupon === "used" ? "사용 완료된 쿠폰" : "QR 코드 열고 사용하기"}</button></div>{qr && <Modal title="직원에게 QR을 보여 주세요" onClose={() => setQr(false)}><div className="qr-use-panel"><p><b>제주몰빵 세종대점</b><small>전 메뉴 10% 할인</small></p><div className="qr-demo" role="img" aria-label="쿠폰 사용 QR 코드"><i /><b /><em /><small>02:59</small></div><strong>CD-1024-0718</strong><small>QR 코드는 3분 동안 유효해요.</small></div><button className="primary" onClick={completeUse}>직원 확인 완료</button></Modal>}</div>;
}

function rewardErrorMessage(error: unknown) {
  const status = error instanceof DailyRewardsApiError ? error.status : 0;
  if (status === 401) return "로그인이 필요해요. 다시 로그인한 뒤 쿠폰을 확인해 주세요.";
  if (status === 403) return "학교 인증을 완료한 뒤 쿠폰을 사용할 수 있어요.";
  if (status === 409) return "QR이 폐기되었거나 PIN을 표시할 수 없어요. 매장 QR을 다시 스캔하거나 다른 쿠폰을 선택해 주세요.";
  if (status === 410) return "이전 쿠폰 사용 방식은 더 이상 지원되지 않아요. 매장 QR을 스캔해 다시 시도해 주세요.";
  if (status === 422) return "쿠폰을 사용할 수 없어요. 매장 QR과 쿠폰 상태를 다시 확인해 주세요.";
  return "연결을 확인한 뒤 다시 시도해 주세요.";
}

function VerifiedCouponNotice({ message }: { message: string | null }) {
  const router = useRouter();
  if (!message) return null;
  return <div className="notice-card"><p>{message}</p>{message.includes("로그인") && <button className="text-button" onClick={() => router.push("/auth")}>로그인하기</button>}{message.includes("학교 인증") && <button className="text-button" onClick={() => router.push("/verification")}>학교 인증하기</button>}</div>;
}

function couponHeading(coupon: Pick<CouponGrant, "benefitType" | "benefitValue">) {
  return `${coupon.benefitType} ${coupon.benefitValue}`;
}

export function ResultScreen() {
  const dataSource = usePrototypeDataSource();
  return dataSource.mode === "real" ? <ProductionResultScreen /> : <DemoResultScreen />;
}

function ProductionResultScreen() {
  const router = useRouter();
  return <div className="result-screen"><div className="result-emblem">🏆</div><p className="eyebrow">MISSION COMPLETE</p><h1>탐험 완료</h1><p>완료 기록과 보상은 서버에서 확인한 뒤 내 계정에 반영됩니다.</p><div className="result-actions"><button className="primary" onClick={() => router.push("/rewards")}>내 쿠폰 확인</button><button className="text-button" onClick={() => router.push("/home")}>홈으로</button></div></div>;
}

export function RewardListScreen() {
  const dataSource = usePrototypeDataSource();
  return dataSource.mode === "real" ? <ProductionRewardListScreen /> : <DemoRewardListScreen />;
}

function ProductionRewardListScreen() {
  const router = useRouter();
  const [coupons, setCoupons] = useState<CouponGrant[]>([]);
  const [qrPayload, setQrPayload] = useState("");
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [intentReady, setIntentReady] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const load = async () => {
    setLoading(true);
    try {
      // This endpoint is intentionally the only list used by the redemption UI.
      setCoupons(await dailyRewardsRepository.listAvailableCoupons());
      setMessage(null);
    } catch (error) {
      setMessage(rewardErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    const request = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(request);
  }, []);
  async function scanQr() {
    if (!qrPayload.trim()) return;
    setScanning(true);
    try {
      setPendingCouponRedemptionIntent(await dailyRewardsRepository.scanCafeQr(qrPayload.trim()));
      // The physical QR value is never retained after the short-lived intent is issued.
      setQrPayload("");
      setIntentReady(true);
      setMessage(null);
    } catch (error) {
      setQrPayload("");
      setPendingCouponRedemptionIntent(null);
      setIntentReady(false);
      setMessage(rewardErrorMessage(error));
    } finally {
      setScanning(false);
    }
  }
  if (loading) return <div className="center-screen"><p>사용 가능한 쿠폰을 불러오는 중이에요.</p></div>;
  return <div className="screen"><header><p className="eyebrow">AVAILABLE COUPONS</p><h1>사용 가능한 쿠폰</h1></header><section className="notice-card"><p>먼저 매장 QR을 스캔해 주세요. QR은 개인 PIN 확인과 사용에만 쓰이며 저장되지 않습니다.</p><label className="field-label">매장 QR 내용<input value={qrPayload} onChange={(event) => setQrPayload(event.target.value)} autoComplete="off" inputMode="text" placeholder="QR을 스캔해 입력" /></label><button className="secondary full-button" disabled={scanning || !qrPayload.trim()} onClick={() => void scanQr()}>{scanning ? "QR을 확인하는 중…" : intentReady ? "매장 QR 확인됨" : "매장 QR 확인"}</button></section><div className="coupon-list">{coupons.length === 0 ? <div className="state-card"><b>🎟️</b><h3>사용 가능한 쿠폰이 없어요</h3><p>개인에게 발급된 쿠폰만 이곳에 표시됩니다.</p></div> : coupons.map((coupon) => <button key={coupon.grantId} className="coupon-card" disabled={!intentReady} onClick={() => { setSelectedCouponGrantId(coupon.grantId); router.push("/rewards/redeem"); }}><div><Tag tone="brand">사용 가능</Tag><h2>{couponHeading(coupon)}</h2><p>{coupon.expiresAt ? `만료 ${new Date(coupon.expiresAt).toLocaleString("ko-KR")}` : "만료일 없음"}</p></div><span>{coupon.benefitValue}</span></button>)}</div><VerifiedCouponNotice message={message} /><button className="text-button full-button" onClick={() => void load()}>새로고침</button></div>;
}

export function RewardDetailScreen() {
  const dataSource = usePrototypeDataSource();
  return dataSource.mode === "real" ? <ProductionRewardDetailScreen /> : <DemoRewardDetailScreen />;
}

function ProductionRewardDetailScreen() {
  const router = useRouter();
  const [coupon, setCoupon] = useState<CouponGrant | null>(null);
  const [intent, setIntent] = useState<CouponRedemptionIntent | null>(() => getPendingCouponRedemptionIntent());
  const [pinDetail, setPinDetail] = useState<CouponPinDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const available = await dailyRewardsRepository.listAvailableCoupons();
        const selected = available.find((item) => item.grantId === getSelectedCouponGrantId()) ?? null;
        if (active) setCoupon(selected);
      } catch (error) {
        if (active) setMessage(rewardErrorMessage(error));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  async function revealPin() {
    if (!coupon || !intent) return;
    setWorking(true);
    try {
      const detail = await dailyRewardsRepository.getCouponPin(coupon.grantId);
      if (detail.status !== "AVAILABLE" || !detail.pin) throw new DailyRewardsApiError(409);
      setPinDetail(detail);
      setMessage(null);
    } catch (error) {
      setPinDetail(null);
      setMessage(rewardErrorMessage(error));
    } finally {
      setWorking(false);
    }
  }

  async function redeem() {
    if (!coupon || !intent || !pinDetail?.pin) return;
    setWorking(true);
    try {
      await dailyRewardsRepository.redeemCoupon(intent.intentToken, coupon.grantId, pinDetail.pin);
      // Do not retain credentials after use. Refetch before leaving so USED disappears immediately.
      setPinDetail(null);
      setIntent(null);
      setPendingCouponRedemptionIntent(null);
      setSelectedCouponGrantId(null);
      await dailyRewardsRepository.listAvailableCoupons();
      router.replace("/rewards");
    } catch (error) {
      setMessage(rewardErrorMessage(error));
    } finally {
      setWorking(false);
    }
  }

  if (loading) return <div className="center-screen"><p>쿠폰을 확인하는 중이에요.</p></div>;
  if (!coupon) return <div className="center-screen"><span className="empty-icon">🎟️</span><h1>사용 가능한 쿠폰을 찾을 수 없어요</h1><p>쿠폰 상태가 변경되었을 수 있습니다.</p><button className="primary" onClick={() => router.replace("/rewards")}>쿠폰 목록으로</button><VerifiedCouponNotice message={message} /></div>;
  return <div className="coupon-detail"><div className="coupon-ticket"><p className="eyebrow">PERSONAL COUPON</p><span>{coupon.benefitValue}</span><h1>{couponHeading(coupon)}</h1><p>{coupon.expiresAt ? `만료 ${new Date(coupon.expiresAt).toLocaleString("ko-KR")}` : "만료일 없음"}</p></div><section className="detail-body"><h2>매장 사용</h2>{!intent ? <><p>매장 QR을 먼저 확인해야 개인 PIN을 볼 수 있어요.</p><button className="primary full-button" onClick={() => router.replace("/rewards")}>매장 QR 확인하기</button></> : <><div className="info-list"><div><span>🏪</span><p><small>사용 매장</small><b>{intent.branch.name}</b>{intent.branch.address && <small>{intent.branch.address}</small>}</p></div></div>{!pinDetail ? <button className="primary full-button" disabled={working} onClick={() => void revealPin()}>{working ? "PIN을 확인하는 중…" : "개인 PIN 확인"}</button> : <><div className="notice-card"><p>개인 PIN</p><strong>{pinDetail.pin}</strong><small>이 PIN은 이 화면을 닫거나 쿠폰 상태가 바뀌면 사라집니다.</small></div><button className="primary full-button" disabled={working} onClick={() => void redeem()}>{working ? "쿠폰을 사용하는 중…" : "직원 확인 후 사용 완료"}</button></>}</>}<VerifiedCouponNotice message={message} /></section></div>;
}
