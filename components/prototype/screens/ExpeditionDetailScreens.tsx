"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createExpeditionRepository, expeditionFailureMessage, type Expedition } from "@/lib/prototype/expeditions";
import { usePrototypeDataSource } from "../ApiFoundationProvider";
import { useDemo } from "../DemoProvider";
import { Modal, Tag } from "../ui";

function scheduledLabel(state: Expedition["scheduledState"]) {
  return state === "UPCOMING" ? "예정된 탐험" : state === "IN_PROGRESS" ? "진행 중인 탐험" : "일정 조율 중";
}

function joinBlockedLabel(reason: string | null) {
  switch (reason) {
    case "ALREADY_JOINED": return "이미 참여한 탐험대예요.";
    case "EXPEDITION_NOT_OPEN": return "지금은 모집이 열려 있지 않아요.";
    case "INVITE_ONLY": return "초대 전용 탐험대예요.";
    case "EXPEDITION_FULL": return "정원이 모두 찼어요.";
    default: return "현재 참여 조건을 충족하지 않아요.";
  }
}

function UnavailableBlocker({ flow }: { flow: "채팅" | "친구 초대" | "약속·체크인" }) {
  return <div className="notice-card">⚠️ {flow} 기능은 아직 서버 계약에 포함되지 않았어요. 실제 API 모드에서는 사용할 수 없습니다.</div>;
}

export function ExpeditionDetailScreen() {
  const pathname = usePathname();
  const router = useRouter();
  const source = usePrototypeDataSource();
  const { state, update, notify } = useDemo();
  const repository = useMemo(() => createExpeditionRepository(source), [source]);
  const expeditionId = pathname.split("/").filter(Boolean).at(-1) ?? "";
  const [expedition, setExpedition] = useState<Expedition | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [failure, setFailure] = useState("");
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    void repository.get(expeditionId).then((result) => {
      if (!active) return;
      setLoading(false);
      if (result.ok) setExpedition(result.data);
      else setFailure(expeditionFailureMessage(result));
    });
    return () => { active = false; };
  }, [expeditionId, repository]);

  async function join() {
    if (!expedition) return;
    setJoining(true);
    const result = await repository.join(expedition.id);
    setJoining(false);
    setConfirm(false);
    if (!result.ok) return setFailure(expeditionFailureMessage(result));
    if (source.mode === "demo") {
      update({ joined: true });
      notify("탐험대에 합류했어요!");
      setExpedition({ ...expedition, hasJoined: true, canJoin: false, joinBlockedReason: "ALREADY_JOINED", memberCount: expedition.memberCount + 1 });
      return;
    }
    const refreshed = await repository.get(expedition.id);
    if (refreshed.ok) setExpedition(refreshed.data);
    else setFailure(expeditionFailureMessage(refreshed));
  }

  if (loading) return <div className="center-screen"><span className="empty-icon">◌</span><h1>탐험대를 불러오는 중이에요</h1></div>;
  if (failure || !expedition) return <div className="center-screen"><span className="empty-icon">!</span><h1>탐험대를 표시할 수 없어요</h1><p>{failure || "요청한 탐험대를 찾지 못했어요."}</p><button className="primary" onClick={() => router.push("/expeditions/teams")}>목록으로 돌아가기</button></div>;

  const joined = source.mode === "demo" ? state.joined : expedition.hasJoined;
  return <div className="detail-screen">
    <div className="expedition-detail-hero">
      {expedition.theme.imageUrl && <img className="expedition-theme-image" src={expedition.theme.imageUrl} alt="" width={640} height={180} style={{ borderRadius: "0.75rem", height: "9rem", objectFit: "cover", width: "100%" }} />}
      <p className="eyebrow">{expedition.theme.title}</p><h1>{expedition.title}</h1>
      <div><Tag tone="mint">{expedition.memberCount}/{expedition.maxMembers}명</Tag><Tag>{scheduledLabel(expedition.scheduledState)}</Tag></div>
    </div>
    <section className="detail-body">
      <div className="info-list">
        <div><span>📅</span><p><small>일정 상태</small><b>{scheduledLabel(expedition.scheduledState)}</b></p></div>
        <div><span>📍</span><p><small>만남 장소</small><b>{expedition.meetingPlace || "아직 정해지지 않았어요"}</b></p></div>
        <div><span>🧩</span><p><small>테마</small><b>{expedition.theme.title}</b></p></div>
        <div><span>🌐</span><p><small>게임 언어</small><b>{expedition.locale}</b></p></div>
      </div>
      <div className="section-title"><h2>함께할 탐사원</h2><small>합류 전 공개 정보</small></div>
      <div className="member-list">
        {expedition.members.map((member, index) => <div key={`${member.displayName ?? "member"}-${index}`}>
          <span>{member.avatarUrl ? <img src={member.avatarUrl} alt="" width={43} height={43} style={{ borderRadius: "inherit", height: "100%", objectFit: "cover", width: "100%" }} /> : "◌"}</span>
          <p><b>{member.displayName || "탐사원"}</b><small>{member.role} · 완료 테마 {member.completedThemeCount}개</small></p>
          {member.representativeTrait && <Tag>{member.representativeTrait}</Tag>}
        </div>)}
        {expedition.members.length === 0 && <div className="notice-card">현재 공개 가능한 멤버 미리보기가 없어요.</div>}
      </div>
      <div className="notice-card">🛡️ 멤버의 원시 식별자, 상세 프로필, 정밀 위치는 표시하지 않아요.</div>
      {unavailable && <UnavailableBlocker flow="채팅" />}
    </section>
    <div className="sticky-actions single">
      {joined
        ? <button className="primary" onClick={() => source.mode === "demo" ? router.push(`/expeditions/${expedition.id}/chat`) : setUnavailable(true)}>채팅방 입장</button>
        : <button className="primary" disabled={!expedition.canJoin || joining} onClick={() => setConfirm(true)}>{expedition.canJoin ? joining ? "합류 중…" : "탐험대 합류하기" : joinBlockedLabel(expedition.joinBlockedReason)}</button>}
    </div>
    {confirm && <Modal title="탐험대에 합류할까요?" onClose={() => setConfirm(false)}>
      <p>{expedition.meetingPlace || "집결 장소는 아직 미정이에요."}<br />서버에 저장된 내 언어와 프로필 조건으로 참여 가능 여부를 다시 확인해요.</p>
      <div className="modal-actions"><button className="secondary" onClick={() => setConfirm(false)}>취소</button><button className="primary" disabled={joining} onClick={join}>{joining ? "확인 중…" : "합류하기"}</button></div>
    </Modal>}
  </div>;
}

export function CreateExpeditionScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const source = usePrototypeDataSource();
  const { state, notify } = useDemo();
  const repository = useMemo(() => createExpeditionRepository(source), [source]);
  const [campusId, setCampusId] = useState(source.mode === "demo" ? "demo-campus" : "");
  const [themeId, setThemeId] = useState(searchParams.get("theme") ?? (source.mode === "demo" ? "missing-key" : ""));
  const [title, setTitle] = useState(source.mode === "demo" ? "금요일 열쇠 원정대" : "");
  const [maxMembers, setMaxMembers] = useState(4);
  const [startsAt, setStartsAt] = useState("");
  const [meetingPlace, setMeetingPlace] = useState("");
  const [recruitmentMode, setRecruitmentMode] = useState<"OPEN" | "INVITE_ONLY">("OPEN");
  const [failure, setFailure] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function create() {
    setFailure("");
    if (!campusId.trim() || !themeId.trim() || !title.trim()) {
      setFailure("캠퍼스 ID, 테마 ID, 탐험대 이름을 입력해 주세요.");
      return;
    }
    if (!Number.isInteger(maxMembers) || maxMembers < 2 || maxMembers > 20) {
      setFailure("정원은 2명에서 20명 사이로 입력해 주세요.");
      return;
    }
    const parsedStartsAt = startsAt ? new Date(startsAt) : null;
    if (parsedStartsAt && Number.isNaN(parsedStartsAt.getTime())) {
      setFailure("올바른 시작 일시를 입력해 주세요.");
      return;
    }
    const isoStartsAt = parsedStartsAt ? parsedStartsAt.toISOString() : null;
    setSubmitting(true);
    const result = await repository.create({
      campusId: campusId.trim(), themeId: themeId.trim(), title: title.trim(), maxMembers,
      locale: state.language, startsAt: isoStartsAt, meetingPlace: meetingPlace.trim() || null, recruitmentMode,
    });
    setSubmitting(false);
    if (!result.ok) return setFailure(expeditionFailureMessage(result));
    if (source.mode === "demo") {
      notify("탐험대를 만들었어요");
      return router.push(recruitmentMode === "INVITE_ONLY" ? "/expeditions/key-friday/invite" : `/expeditions/${result.data.id}`);
    }
    router.push(`/expeditions/${result.data.id}`);
  }

  if (source.mode === "demo" && !state.license) return <LicenseBlocked />;
  return <section className="form-screen">
    <h1>새 탐험대 만들기</h1>
    <p>호스트와 참여 조건은 서버가 인증된 내 프로필에서 결정해요.</p>
    <label>캠퍼스 ID<input value={campusId} onChange={(event) => setCampusId(event.target.value)} placeholder="캠퍼스 UUID" /></label>
    <label>테마 ID<input value={themeId} onChange={(event) => setThemeId(event.target.value)} placeholder="공개 테마 UUID" /></label>
    <label>탐험대 이름<input value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} placeholder="예: 금요일 열쇠 원정대" /></label>
    <label>정원<input type="number" min={2} max={20} value={maxMembers} onChange={(event) => setMaxMembers(Number(event.target.value))} /></label>
    <label>시작 일시 (선택)<input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} /></label>
    <label>만남 장소 (선택)<input value={meetingPlace} maxLength={300} onChange={(event) => setMeetingPlace(event.target.value)} placeholder="텍스트로만 입력해 주세요" /></label>
    <fieldset><legend>모집 방식</legend><div className="choice-grid compact">
      <button type="button" data-selected={recruitmentMode === "OPEN"} onClick={() => setRecruitmentMode("OPEN")}><b>새로운 탐사원</b><span>조건이 맞는 사용자에게 공개</span></button>
      <button type="button" data-selected={recruitmentMode === "INVITE_ONLY"} onClick={() => setRecruitmentMode("INVITE_ONLY")}><b>친구 탐험대</b><span>초대 전용으로 만들기</span></button>
    </div></fieldset>
    <div className="notice-card">테마별 최대 인원과 참여 가능 여부는 서버 응답으로 확인해요. 정밀 좌표나 멤버 ID는 전송하지 않아요.</div>
    {source.mode === "real" && recruitmentMode === "INVITE_ONLY" && <UnavailableBlocker flow="친구 초대" />}
    {failure && <div className="notice-card">⚠️ {failure}</div>}
    <button className="primary bottom-action" disabled={submitting} onClick={create}>{submitting ? "만드는 중…" : "탐험대 만들기"}</button>
  </section>;
}

function LicenseBlocked() {
  const router = useRouter();
  return <div className="center-screen blocked"><span>🎫</span><h1>탐사 라이선스가 필요해요</h1><p>탐험대를 만들거나 합류하려면 라이선스를 복구해 주세요.</p><button className="primary" onClick={() => router.push("/my/license")}>라이선스 확인</button></div>;
}

export function InviteScreen() {
  const source = usePrototypeDataSource();
  const { notify } = useDemo();
  const [selected, setSelected] = useState<string[]>([]);
  if (source.mode === "real") return <section className="screen"><div className="screen-intro"><h1>친구 초대</h1></div><UnavailableBlocker flow="친구 초대" /></section>;
  return <section className="screen"><div className="screen-intro"><h1>친구 초대</h1><p>함께 플레이할 친구를 선택해 주세요.</p></div><div className="friend-select-list">{["캠퍼스루키", "미로냥", "사진곰"].map((name, index) => <button key={name} data-selected={selected.includes(name)} onClick={() => setSelected((items) => items.includes(name) ? items.filter((item) => item !== name) : [...items, name])}><span>{["🦊", "🐈", "🐻"][index]}</span><b>{name}</b><i>{selected.includes(name) ? "✓" : "＋"}</i></button>)}</div><button className="secondary full-button" onClick={() => notify("초대 링크를 복사했어요")}>🔗 초대 링크 복사</button><button className="primary bottom-action" disabled={!selected.length} onClick={() => notify(`${selected.length}명에게 초대를 보냈어요`)}>선택한 친구 초대</button></section>;
}
