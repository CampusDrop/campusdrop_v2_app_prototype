"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createMyRepository, type CatalogItem } from "@/lib/api/my";
import { hobbyOptions, interestOptions, type PreferenceOption } from "@/lib/prototype/data";
import { usePrototypeDataSource } from "../ApiFoundationProvider";
import { useDemo } from "../DemoProvider";

function useMyRepository() {
  const source = usePrototypeDataSource();
  return useMemo(() => source.mode === "real" ? createMyRepository(source.client) : null, [source]);
}

function nextForFailure(kind: string, router: ReturnType<typeof useRouter>) {
  if (kind === "AUTHENTICATION_REQUIRED") router.push("/auth");
  else if (kind === "VERIFICATION_REQUIRED") router.push("/verification");
}

export function ProfileSetupScreen() {
  const router = useRouter();
  const repository = useMyRepository();
  const { state, update } = useDemo();
  const [nickname, setNickname] = useState(state.nickname);
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    if (!repository) return;
    void repository.getProfile().then((result) => {
      if (result.ok) { setNickname(result.data.displayName); setBio(result.data.bio ?? ""); }
      else nextForFailure(result.error.kind, router);
    });
  }, [repository, router]);

  async function save() {
    if (!repository) { update({ nickname, profileReady: true }); router.push("/profile/interests"); return; }
    setSaving(true); setInvalid(false);
    const result = await repository.updateProfile({ displayName: nickname, bio: bio || null, avatarUrl: null });
    setSaving(false);
    if (result.ok) router.push("/profile/interests");
    else { setInvalid(true); nextForFailure(result.error.kind, router); }
  }
  return <section className="form-screen"><p className="step-label">프로필 · 기본 정보</p><h1>탐사원 프로필을<br />만들어 볼까요?</h1><button className="profile-picker" disabled><span>🧭</span><small>프로필 이미지는 아직 변경할 수 없어요</small></button><label>이름<input maxLength={40} value={nickname} onChange={(event) => setNickname(event.target.value)} /></label><label>소개 (선택)<textarea maxLength={500} rows={3} value={bio} onChange={(event) => setBio(event.target.value)} /></label><p className="muted">성별은 현재 프로필 API에 포함되지 않아 저장하지 않아요.</p>{invalid && <p className="muted">저장할 수 없어요. 입력 내용을 확인해 주세요.</p>}<button className="primary bottom-action" disabled={!nickname.trim() || saving} onClick={save}>{saving ? "저장 중…" : "다음"}</button></section>;
}

export function InterestsScreen() {
  const router = useRouter();
  const repository = useMyRepository();
  const { state, update } = useDemo();
  const [options, setOptions] = useState<PreferenceOption[]>(interestOptions);
  const [selected, setSelected] = useState<string[]>(state.interests);
  const [saving, setSaving] = useState(false);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    if (!repository) return;
    void repository.getInterests(state.language).then((result) => {
      if (result.ok) { setOptions(toOptions(result.data, interestOptions)); setSelected([]); }
      else nextForFailure(result.error.kind, router);
    });
  }, [repository, router, state.language]);
  async function continueNext() {
    if (!repository) { update({ interests: selected }); router.push("/profile/hobbies"); return; }
    setSaving(true); setInvalid(false);
    const result = await repository.updateInterests(selected);
    setSaving(false);
    if (result.ok) router.push("/profile/hobbies"); else { setInvalid(true); nextForFailure(result.error.kind, router); }
  }
  return <PreferenceScreen step="프로필 · 관심사" title="평소 관심 있는 분야를 골라 주세요" description="탐험대와 테마를 추천하는 데 활용해요." options={options} selected={selected} codeSelection={Boolean(repository)} onToggle={(item) => setSelected((items) => items.includes(item) ? items.filter((value) => value !== item) : [...items, item])} action={saving ? "저장 중…" : "취미 선택하기"} invalid={invalid} onContinue={continueNext} />;
}

export function HobbiesScreen() {
  const router = useRouter();
  const repository = useMyRepository();
  const { state, update } = useDemo();
  const [options, setOptions] = useState<PreferenceOption[]>(hobbyOptions);
  const [selected, setSelected] = useState<string[]>(state.hobbies);
  const [saving, setSaving] = useState(false);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    if (!repository) return;
    void repository.getHobbies(state.language).then((result) => {
      if (result.ok) { setOptions(toOptions(result.data, hobbyOptions)); setSelected([]); }
      else nextForFailure(result.error.kind, router);
    });
  }, [repository, router, state.language]);
  async function finish() {
    if (!repository) { update({ hobbies: selected, license: true, onboarded: true }); router.push("/home"); return; }
    setSaving(true); setInvalid(false);
    const result = await repository.updateHobbies(selected);
    setSaving(false);
    if (result.ok) router.push("/home"); else { setInvalid(true); nextForFailure(result.error.kind, router); }
  }
  return <PreferenceScreen step="프로필 · 취미" title="직접 즐기는 취미를 골라 주세요" description="함께 활동하기 좋은 친구를 찾는 데 활용해요." options={options} selected={selected} codeSelection={Boolean(repository)} onToggle={(item) => setSelected((items) => items.includes(item) ? items.filter((value) => value !== item) : [...items, item])} action={saving ? "저장 중…" : "가입 완료하기"} invalid={invalid} onContinue={finish} />;
}

function toOptions(items: CatalogItem[], fallback: PreferenceOption[]): PreferenceOption[] {
  return items.map((item, index) => ({ id: item.code, label: item.name, image: fallback[index % fallback.length]?.image ?? "/onboarding/friends.webp" }));
}

function PreferenceScreen({ step, title, description, options, selected, codeSelection, onToggle, action, invalid, onContinue }: { step: string; title: string; description: string; options: PreferenceOption[]; selected: string[]; codeSelection: boolean; onToggle: (item: string) => void; action: string; invalid: boolean; onContinue: () => void }) {
  return <section className="onboarding-screen preference-screen"><div className="preference-intro"><p className="step-label">{step}</p><h1>{title}</h1><p className="muted">{description}</p></div><div className="preference-grid">{options.map((item) => { const value = codeSelection ? item.id : item.label; return <button key={item.id} data-selected={selected.includes(value)} onClick={() => onToggle(value)} aria-pressed={selected.includes(value)}><Image src={`${import.meta.env.BASE_URL}${item.image.slice(1)}`} alt="" fill sizes="(min-width: 400px) 25vw, 33vw" unoptimized /><span>{item.label}</span><i>✓</i></button>; })}</div><div className="preference-footer">{invalid && <p className="selection-count">저장할 수 없어요. 선택을 확인해 주세요.</p>}<p className="selection-count">{selected.length}개 선택 · 최대 10개</p><button className="primary" disabled={!selected.length || selected.length > 10} onClick={onContinue}>{action}</button></div></section>;
}
