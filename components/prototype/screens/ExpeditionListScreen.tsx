"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createExpeditionRepository, expeditionFailureMessage, type Expedition } from "@/lib/prototype/expeditions";
import { usePrototypeDataSource } from "../ApiFoundationProvider";
import { useDemo } from "../DemoProvider";
import { Tag } from "../ui";

function scheduleLabel(state: Expedition["scheduledState"]) {
  return state === "UPCOMING" ? "예정됨" : state === "IN_PROGRESS" ? "진행 중" : "일정 미정";
}

function ExpeditionListCard({ expedition }: { expedition: Expedition }) {
  const router = useRouter();
  return <button className="expedition-card" onClick={() => router.push(`/expeditions/${expedition.id}`)}>
    <div className="expedition-top"><Tag tone="mint">{expedition.memberCount}/{expedition.maxMembers}명</Tag><small>{scheduleLabel(expedition.scheduledState)}</small></div>
    <div className="expedition-card-title">
      {expedition.theme.imageUrl ? <img src={expedition.theme.imageUrl} alt="" width={40} height={40} style={{ borderRadius: "0.55rem", objectFit: "cover" }} /> : <span aria-hidden="true">🧩</span>}
      <div><small>{expedition.theme.title}</small><h3>{expedition.title}</h3></div>
    </div>
    <p>📍 {expedition.meetingPlace || "집결 장소 미정"}</p>
    <div className="member-row">
      {expedition.members.slice(0, 3).map((member, index) => <span key={`${member.displayName ?? "member"}-${index}`} aria-label={member.displayName ?? "탐사원"}>{member.avatarUrl ? <img src={member.avatarUrl} alt="" width={30} height={30} style={{ borderRadius: "inherit", height: "100%", objectFit: "cover", width: "100%" }} /> : "◌"}</span>)}
      <small>{expedition.hasJoined ? "내가 참여한 탐험대" : expedition.canJoin ? "참여 조건을 확인해 보세요" : "현재 참여할 수 없어요"}</small>
    </div>
  </button>;
}

export function ExpeditionListScreen() {
  const router = useRouter();
  const source = usePrototypeDataSource();
  const { state } = useDemo();
  const repository = useMemo(() => createExpeditionRepository(source), [source]);
  const [tab, setTab] = useState<"available" | "mine">("available");
  const [items, setItems] = useState<Expedition[]>([]);
  const [failure, setFailure] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void repository.list().then((result) => {
      if (!active) return;
      setLoading(false);
      if (result.ok) setItems(result.data);
      else setFailure(expeditionFailureMessage(result));
    });
    return () => { active = false; };
  }, [repository]);

  const visibleItems = tab === "mine"
    ? items.filter((item) => source.mode === "demo" ? state.joined && item.hasJoined : item.hasJoined)
    : items.filter((item) => item.canJoin && !item.hasJoined);

  return <div className="screen">
    <section className="screen-intro"><p className="eyebrow">FIND YOUR CREW</p><h1>함께할 탐사원을<br />찾아보세요</h1></section>
    <div className="wide-tabs">
      <button data-active={tab === "available"} onClick={() => setTab("available")}>참여 가능</button>
      <button data-active={tab === "mine"} onClick={() => setTab("mine")}>내 탐험대</button>
    </div>
    {tab === "available" && <div className="matching-notice">✨ 서버가 내 언어와 저장된 프로필 조건에 맞는 모집만 보여줘요.</div>}
    {loading && <div className="state-card"><b>◌</b><h3>탐험대를 불러오는 중이에요</h3></div>}
    {failure && <div className="state-card"><b>!</b><h3>탐험대를 표시할 수 없어요</h3><p>{failure}</p><button className="secondary" onClick={() => window.location.reload()}>다시 시도</button></div>}
    {!loading && !failure && <div className="expedition-list">
      {visibleItems.map((expedition) => <ExpeditionListCard key={expedition.id} expedition={expedition} />)}
      {visibleItems.length === 0 && <div className="state-card"><b>○</b><h3>{tab === "mine" ? "아직 참여한 탐험대가 없어요" : "현재 참여 가능한 탐험대가 없어요"}</h3><p>새로운 모집이 생기면 다시 확인해 주세요.</p></div>}
    </div>}
    <button className="floating-create" onClick={() => source.mode === "demo" && !state.license ? router.push("/my/license") : router.push("/expeditions/new")}>＋ 탐험대 만들기</button>
  </div>;
}
