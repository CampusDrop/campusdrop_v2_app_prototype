"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createMyRepository, type ArtifactSeason, type MyLevel, type MyOverview, type Profile } from "@/lib/api/my";
import type { ApiFailure } from "@/lib/api/response";
import { usePrototypeDataSource } from "../ApiFoundationProvider";
import { useDemo } from "../DemoProvider";
import { Modal, Progress, Tag } from "../ui";

function useMyRepository() {
  const source = usePrototypeDataSource();
  return useMemo(() => source.mode === "real" ? createMyRepository(source.client) : null, [source]);
}

function FailureState({ failure }: { failure: ApiFailure }) {
  const router = useRouter();
  if (failure.kind === "AUTHENTICATION_REQUIRED") return <div className="state-card"><b>🔐</b><h3>로그인이 필요해요</h3><p>다시 로그인한 뒤 내 정보를 확인해 주세요.</p><button className="primary" onClick={() => router.push("/auth")}>로그인하기</button></div>;
  if (failure.kind === "VERIFICATION_REQUIRED") return <div className="state-card"><b>✓</b><h3>학교 인증이 필요해요</h3><p>인증을 완료하면 이 정보를 이용할 수 있어요.</p><button className="primary" onClick={() => router.push("/verification")}>인증하기</button></div>;
  return <div className="state-card"><b>!</b><h3>지금 불러올 수 없어요</h3><p>{failure.kind === "VALIDATION" ? "입력 내용을 확인해 주세요." : "잠시 후 다시 시도해 주세요."}</p></div>;
}

function formatDate(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? "" : new Intl.DateTimeFormat("ko", { month: "long", day: "numeric" }).format(parsed);
}

export function MyScreen() {
  const router = useRouter();
  const repository = useMyRepository();
  const { state, notify } = useDemo();
  const [overview, setOverview] = useState<MyOverview | null>(null);
  const [artifacts, setArtifacts] = useState<ArtifactSeason[] | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!repository) return;
    let alive = true;
    void Promise.all([repository.getOverview(state.language), repository.getArtifacts(state.language)]).then(([overviewResult, artifactsResult]) => {
      if (!alive) return;
      if (overviewResult.ok) setOverview(overviewResult.data); else setFailure(overviewResult.error);
      if (artifactsResult.ok) setArtifacts(artifactsResult.data); else if (!overviewResult.ok) setFailure(artifactsResult.error);
    });
    return () => { alive = false; };
  }, [repository, state.language]);

  if (repository && failure) return <div className="screen my-screen"><FailureState failure={failure} /></div>;
  if (repository && !overview) return <div className="screen my-screen"><div className="state-card"><b>◌</b><h3>내 정보를 불러오는 중이에요</h3></div></div>;

  const viewer = overview?.viewer;
  const displayName = viewer?.displayName ?? state.nickname;
  const traits = overview ? [...overview.interests, ...overview.hobbies].slice(0, 4).map((item) => item.name).join(" · ") : "카페 · 게임 · 사진 · 여행";
  const completedCount = overview?.completedThemeCount ?? (state.completed ? 4 : 3);
  const friendCount = overview?.friendCount ?? state.friends.length;
  const couponCount = overview?.coupons.availableCount ?? (state.coupon === "available" ? 1 : 0);
  const xp = viewer?.xpTotal ?? state.xp;
  const nextXp = viewer?.nextLevelXp ?? 1600;
  const level = viewer?.level ?? state.level;
  const levelTitle = viewer?.levelTitle ?? "캠퍼스 탐험가";
  const artifactProgress = artifacts ? artifacts.reduce((total, item) => total + item.discoveredCount, 0) + "/" + artifacts.reduce((total, item) => total + item.artifactCount, 0) : null;
  const menus = [
    ["✓", "완료한 테마", "/my/completed", String(completedCount)],
    ["◆", "숨은 유물 도감", "/my/artifacts", artifactProgress],
    ["✦", "레벨·경험치", "/my/level", null],
    ["🎟️", "쿠폰", "/rewards", `${couponCount}장`],
    ["♧", "친구", "/friends", String(friendCount)],
    ["⚙", "설정", "/settings", null],
  ];
  async function beginProfileEdit() {
    if (!repository) { notify("프로필 편집은 데모 상태에만 저장됩니다"); return; }
    const result = await repository.getProfile();
    if (result.ok) { setProfile(result.data); setEditing(true); }
    else setFailure(result.error);
  }
  return <div className="screen my-screen">
    <section className="profile-hero"><span>🧭</span><div>{viewer?.schoolVerified !== false && <Tag tone="mint">✓ 학교 인증</Tag>}<h1>{displayName}</h1><p>{traits || "선택한 관심사가 아직 없어요"}</p></div><button onClick={beginProfileEdit}>편집</button></section>
    <section className="my-level-card" onClick={() => router.push("/my/level")}><div><b>Lv.{level} {levelTitle}</b><small>{viewer?.nextLevelXp == null && overview ? "최고 레벨에 도달했어요" : `다음 레벨까지 ${Math.max(0, nextXp - xp).toLocaleString()} XP`}</small></div><Progress value={xp} max={Math.max(nextXp, xp || 1)} /></section>
    <div className="profile-stats"><div><b>{completedCount}</b><small>완료 테마</small></div><div><b>{friendCount}</b><small>친구</small></div><div><b>{couponCount}</b><small>쿠폰</small></div></div>
    <div className="my-menu">{menus.map(([icon, label, path, value]) => <button key={path} onClick={() => router.push(path)}><span>{icon}</span><b>{label}</b><small>{value}</small><i>›</i></button>)}</div>
    {editing && repository && profile && <ProfileEditModal initial={profile} onClose={() => setEditing(false)} onSaved={(nextProfile) => { setProfile(nextProfile); setOverview((current) => current ? { ...current, viewer: { ...current.viewer, displayName: nextProfile.displayName, avatarUrl: nextProfile.avatarUrl } } : current); setEditing(false); }} repository={repository} />}
  </div>;
}

function ProfileEditModal({ initial, repository, onClose, onSaved }: { initial: Profile; repository: NonNullable<ReturnType<typeof useMyRepository>>; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [bio, setBio] = useState(initial.bio ?? "");
  const [saving, setSaving] = useState(false);
  const [invalid, setInvalid] = useState(false);
  async function save() {
    setSaving(true); setInvalid(false);
    const result = await repository.updateProfile({ displayName, bio: bio || null, avatarUrl: initial.avatarUrl });
    setSaving(false);
    if (result.ok) onSaved(result.data);
    else if (result.error.kind === "AUTHENTICATION_REQUIRED") router.push("/auth");
    else if (result.error.kind === "VERIFICATION_REQUIRED") router.push("/verification");
    else setInvalid(true);
  }
  return <Modal title="프로필 편집" onClose={onClose}><label>이름<input maxLength={40} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label><label>소개<textarea maxLength={500} rows={3} value={bio} onChange={(event) => setBio(event.target.value)} /></label>{invalid && <p className="muted">저장할 수 없어요. 입력 내용을 확인해 주세요.</p>}<button className="primary" disabled={!displayName.trim() || saving} onClick={save}>{saving ? "저장 중…" : "저장"}</button></Modal>;
}

export function CompletedThemesScreen() {
  const repository = useMyRepository();
  const { state } = useDemo();
  const [overview, setOverview] = useState<MyOverview | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  useEffect(() => { if (repository) void repository.getOverview(state.language).then((result) => result.ok ? setOverview(result.data) : setFailure(result.error)); }, [repository, state.language]);
  if (repository && failure) return <div className="screen"><FailureState failure={failure} /></div>;
  if (repository && !overview) return <div className="screen"><div className="state-card"><b>◌</b><h3>완료 기록을 불러오는 중이에요</h3></div></div>;
  const records = overview?.completedThemes ?? (state.completed ? [{ themeId: "demo", title: "사라진 총장의 열쇠", completedAt: "", image: { imageUrl: "", altText: "" } }] : []);
  return <div className="screen">{records.length ? <div className="completed-list">{records.map((theme) => <article key={theme.themeId}><div>✓</div><Tag tone="mint">완료</Tag><h2>{theme.title}</h2><p>{theme.completedAt ? `${formatDate(theme.completedAt)} 완료` : "데모 완료 기록"}</p></article>)}</div> : <div className="state-card"><b>🧩</b><h3>완료한 테마가 없어요</h3><p>첫 캠퍼스 탐험을 시작해 보세요.</p></div>}</div>;
}

export function LevelScreen() {
  const repository = useMyRepository();
  const { state } = useDemo();
  const [level, setLevel] = useState<MyLevel | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  useEffect(() => { if (repository) void repository.getLevel(state.language).then((result) => result.ok ? setLevel(result.data) : setFailure(result.error)); }, [repository, state.language]);
  if (repository && failure) return <div className="screen"><FailureState failure={failure} /></div>;
  if (repository && !level) return <div className="screen"><div className="state-card"><b>◌</b><h3>레벨을 불러오는 중이에요</h3></div></div>;
  const xpTotal = level?.xpTotal ?? state.xp;
  const current = level?.current ?? { level: state.level, title: "캠퍼스 탐험가", minimumXp: 0 };
  const max = level?.next?.minimumXp ?? Math.max(xpTotal, 1);
  const history = level?.history ?? [];
  return <div className="screen level-screen"><section className="level-hero"><div className="level-orbit"><span>{current.level}</span></div><p>현재 레벨</p><h1>Lv.{current.level} {current.title}</h1><Progress value={xpTotal - current.minimumXp} max={Math.max(1, max - current.minimumXp)} /><small>{xpTotal.toLocaleString()} XP{level?.xpToNextLevel != null ? ` · 다음 레벨까지 ${level.xpToNextLevel.toLocaleString()} XP` : ""}</small></section><section className="content-section"><h2>경험치 획득 내역</h2>{history.length ? <div className="xp-history">{history.map((entry) => <div key={entry.id}><span>{entry.delta >= 0 ? "✦" : "−"}</span><p><b>{entry.reason}</b><small>{formatDate(entry.createdAt)}</small></p><strong>{entry.delta >= 0 ? "＋" : ""}{entry.delta.toLocaleString()} XP</strong></div>)}</div> : <div className="state-card"><b>○</b><h3>경험치 기록이 없어요</h3></div>}</section></div>;
}

/** There is no server-backed exploration-license entitlement in the current contract. */
export function LicenseScreen() {
  const router = useRouter();
  return <div className="screen license-screen"><div className="state-card"><b>▣</b><h3>라이선스 정보는 아직 제공되지 않아요</h3><p>현재 API에는 라이선스 상태나 구매 권한이 없습니다. 임의의 권한 또는 결제 상태를 표시하지 않아요.</p><button className="primary" onClick={() => router.push("/my")}>MY로 돌아가기</button></div></div>;
}
