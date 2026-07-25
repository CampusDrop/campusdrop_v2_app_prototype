"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";

type ColorKey = "brand" | "sub" | "accent" | "text" | "background" | "danger";
type ColorSet = Record<ColorKey, string>;
type PreviewKey = "all" | "home" | "expedition" | "collection" | "auth" | "my";

const defaultColors: ColorSet = {
  brand: "#1E5F29",
  sub: "#E2EEE4",
  accent: "#C67314",
  text: "#1E2620",
  background: "#F4F2EA",
  danger: "#F04452",
};

const colorFields: Array<{ key: ColorKey; label: string; token: string; description: string }> = [
  { key: "brand", label: "핵심 행동", token: "action.primary", description: "주요 CTA, 링크, 진행 상태" },
  { key: "sub", label: "약한 행동", token: "action.primaryWeak", description: "선택 영역과 아이콘 배경" },
  { key: "accent", label: "특별 신호", token: "status.signal", description: "탐사 신호와 특별 보상 전용" },
  { key: "text", label: "기본 글자", token: "text.primary", description: "제목, 금액, 본문에 사용하는 글자" },
  { key: "background", label: "앱 배경", token: "surface.canvas", description: "흰 카드 뒤에 놓이는 기본 바탕" },
  { key: "danger", label: "오류·금지", token: "status.danger", description: "오류, 금지, 즉시 확인할 상태" },
];

function isHex(value: string) {
  return /^#[0-9A-F]{6}$/i.test(value);
}

function normalizeHex(value: string) {
  const trimmed = value.trim().toUpperCase();
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

function hexToRgb(value: string) {
  const hex = value.slice(1);
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

function mixHex(base: string, target: string, targetWeight: number) {
  const from = hexToRgb(base);
  const to = hexToRgb(target);
  return rgbToHex(
    from.r + (to.r - from.r) * targetWeight,
    from.g + (to.g - from.g) * targetWeight,
    from.b + (to.b - from.b) * targetWeight,
  );
}

function luminance(hex: string) {
  const { r, g, b } = hexToRgb(hex);
  const channels = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrastRatio(foreground: string, background: string) {
  const light = Math.max(luminance(foreground), luminance(background));
  const dark = Math.min(luminance(foreground), luminance(background));
  return (light + 0.05) / (dark + 0.05);
}

function bestOnColor(background: string) {
  return contrastRatio("#FFFFFF", background) >= contrastRatio("#111111", background) ? "#FFFFFF" : "#111111";
}

function MiniNav({ active }: { active: "home" | "explore" | "my" }) {
  return (
    <nav className="design-mini-nav" aria-hidden="true">
      <span data-active={active === "home"}><b>⌂</b><small>홈</small></span>
      <span><b>◇</b><small>테마</small></span>
      <span className="design-mini-nav-primary" data-active={active === "explore"}><b>⌖</b><small>탐험</small></span>
      <span><b>♧</b><small>커뮤니티</small></span>
      <span data-active={active === "my"}><b>●</b><small>MY</small></span>
    </nav>
  );
}

function PreviewFrame({ index, title, children }: { index: string; title: string; children: ReactNode }) {
  return (
    <article className="design-preview-card">
      <header><span>{index}</span><b>{title}</b></header>
      <div className="design-phone">{children}</div>
    </article>
  );
}

function HomePreview() {
  return (
    <div className="design-screen design-home-preview">
      <div className="design-app-head"><strong>CampusDrop</strong><i>•••</i></div>
      <section className="design-greeting"><div><h3><span>세종탐험가님</span><span>오늘도 떠나볼까요?</span></h3></div><span>🧭</span></section>
      <section className="design-level"><div><b>Lv.3 캠퍼스 탐험가</b><small>다음 레벨까지 360 XP</small></div><i><em /></i></section>
      <section className="design-explore-banner"><span>⌖</span><div><small>DAILY TREASURE · 0/3</small><b>캠퍼스에 보물상자가 나타났어요</b></div><strong>탐사하기 ›</strong></section>
      <div className="design-section-title"><div><small>TODAY</small><b>오늘 가능한 테마</b></div><span>전체 보기</span></div>
      <div className="design-theme-row"><article><span>🔑</span><small>MAIN THEME</small><b>사라진 총장의 열쇠</b></article><article><span>🕰️</span><small>NEW</small><b>시간표에 없는 강의실</b></article></div>
      <MiniNav active="home" />
    </div>
  );
}

function ExpeditionPreview() {
  return (
    <div className="design-screen design-map-preview">
      <div className="design-map-grid" />
      <div className="design-map-fog" />
      <div className="design-map-hud"><small>7월 탐사 시즌</small><b>사라진 총장의 열쇠</b><span>유물 2/5</span></div>
      <div className="design-map-coordinate">37.5502° N · GPS 연결됨</div>
      <div className="design-map-marker"><i>⌖</i><small>탐사대 위치</small></div>
      <div className="design-map-signal"><i>▣</i><small>신호 발견</small></div>
      <section className="design-mission-sheet"><small>오늘의 탐사 · 지점 A</small><div><h3>종탑 남쪽 정원</h3><span>약 8분</span></div><p>종소리가 가장 먼저 닿는 곳</p><button>탐사 개시 <i>1/3</i></button></section>
      <MiniNav active="explore" />
    </div>
  );
}

function CollectionPreview() {
  return (
    <div className="design-screen design-collection-preview">
      <div className="design-app-head design-head-dark"><strong>유물 도감</strong><i>•••</i></div>
      <section className="design-collection-hero"><small>MONTHLY MAIN THEME</small><h3>7월 메인 테마<br />유물 도감</h3><div><span>🔑</span><p><small>이번 달 메인 테마</small><b>사라진 총장의 열쇠</b></p><i>진행 중</i></div><label><span>COLLECTION PROGRESS</span><b>2 / 5</b></label><em><i /></em></section>
      <div className="design-section-title"><div><small>JULY ARTIFACTS</small><b>7월 유물 5종</b></div><span>2 / 5</span></div>
      <article className="design-artifact-card"><small>NO.02</small><span>🗝️</span><p><small>RARE ARTIFACT</small><b>빛바랜 열쇠 조각</b></p><i>✓ 도감 등록 완료</i></article>
      <MiniNav active="my" />
    </div>
  );
}

function AuthPreview() {
  return (
    <div className="design-screen design-auth-preview">
      <div className="design-auth-brand"><span>◆</span><strong>CampusDrop</strong></div>
      <small className="design-step">필수 1 / 2</small>
      <h3>계정으로<br />로그인해 주세요</h3>
      <p>세 가지 방법 중 하나를 선택해야 계속할 수 있어요.</p>
      <div className="design-providers"><button><span>💬</span><b>카카오</b></button><button><span>G</span><b>Google</b></button><button><span>●</span><b>Apple</b></button></div>
      <div className="design-auth-notice"><i>!</i><span><b>학교 인증이 필요해요</b><small>로그인 다음 화면에서 안내합니다.</small></span></div>
      <small className="design-legal">계속하면 이용약관 및 개인정보처리방침에 동의합니다.</small>
    </div>
  );
}

function MyPreview() {
  return (
    <div className="design-screen design-my-preview">
      <div className="design-app-head"><strong>CampusDrop</strong><i>•••</i></div>
      <section className="design-profile"><span>🧭</span><div><small>✓ 세종대학교 인증</small><h3>세종탐험가</h3><p>카페 · 게임 · 사진 · 여행</p></div><button>편집</button></section>
      <section className="design-my-level"><div><b>Lv.3 캠퍼스 탐험가</b><small>다음 레벨까지 360 XP</small></div><i><em /></i></section>
      <div className="design-stats"><span><b>3</b><small>완료 테마</small></span><span><b>4</b><small>친구</small></span><span><b>1</b><small>쿠폰</small></span></div>
      <div className="design-my-menu"><span><i>◆</i><b>숨은 유물 도감</b><em>›</em></span><span><i>✦</i><b>레벨·경험치</b><em>›</em></span><span><i>🎟</i><b>쿠폰</b><em>›</em></span><span><i className="danger">!</i><b>오류 상태 예시</b><em>›</em></span></div>
      <MiniNav active="my" />
    </div>
  );
}

export function DesignLabScreen() {
  const router = useRouter();
  const [colors, setColors] = useState<ColorSet>(defaultColors);
  const [drafts, setDrafts] = useState<ColorSet>(defaultColors);
  const [copyStatus, setCopyStatus] = useState("");
  const [selectedPreview, setSelectedPreview] = useState<PreviewKey>("all");

  const previews: Array<{ key: Exclude<PreviewKey, "all">; index: string; title: string; content: ReactNode }> = [
    { key: "home", index: "01", title: "홈", content: <HomePreview /> },
    { key: "expedition", index: "02", title: "탐사 지도", content: <ExpeditionPreview /> },
    { key: "collection", index: "03", title: "유물 도감", content: <CollectionPreview /> },
    { key: "auth", index: "04", title: "로그인", content: <AuthPreview /> },
    { key: "my", index: "05", title: "마이", content: <MyPreview /> },
  ];
  const visiblePreviews = selectedPreview === "all"
    ? previews
    : previews.filter((preview) => preview.key === selectedPreview);

  const previewStyle = useMemo(() => ({
    "--lab-brand": colors.brand,
    "--lab-brand-deep": mixHex(colors.brand, "#1E2620", 0.55),
    "--lab-sub": colors.sub,
    "--lab-accent": colors.accent,
    "--lab-text": colors.text,
    "--lab-muted": mixHex(colors.text, colors.background, 0.43),
    "--lab-background": colors.background,
    "--lab-surface": "#FFFDF8",
    "--lab-surface-soft": mixHex(colors.background, "#FFFDF8", 0.55),
    "--lab-border": mixHex(colors.text, colors.background, 0.82),
    "--lab-danger": colors.danger,
    "--lab-on-brand": bestOnColor(colors.brand),
    "--lab-on-accent": bestOnColor(colors.accent),
  } as CSSProperties), [colors]);

  const contrastChecks = [
    { label: "본문 / 배경", value: contrastRatio(colors.text, colors.background), minimum: 4.5 },
    { label: "밝은 글자 / 핵심 버튼", value: contrastRatio("#FFFDF8", colors.brand), minimum: 3 },
    { label: "본문 / 종이 카드", value: contrastRatio(colors.text, "#FFFDF8"), minimum: 4.5 },
  ];

  function updateDraft(key: ColorKey, rawValue: string) {
    const value = normalizeHex(rawValue);
    setDrafts((current) => ({ ...current, [key]: value }));
    if (isHex(value)) setColors((current) => ({ ...current, [key]: value }));
  }

  function resetColors() {
    setColors(defaultColors);
    setDrafts(defaultColors);
    setCopyStatus("");
  }

  async function copyTokens() {
    const tokenText = JSON.stringify({
      "surface.canvas": colors.background,
      "surface.card": "#FFFDF8",
      "text.primary": colors.text,
      "text.secondary": mixHex(colors.text, colors.background, 0.43),
      "action.primary": colors.brand,
      "action.primaryWeak": colors.sub,
      "status.signal": colors.accent,
      "status.danger": colors.danger,
    }, null, 2);
    await navigator.clipboard?.writeText(tokenText);
    setCopyStatus("토큰을 복사했어요");
  }

  return (
    <main className="design-lab-page">
      <header className="design-lab-header">
        <div><span>CampusDrop · DESIGN LAB</span><h1>색상 토큰과 배치 미리보기</h1><p>중립색으로 화면의 구조를 만들고, 핵심 행동과 상태에만 색을 배치합니다. 입력한 값은 아래 미리보기에만 적용되며 실제 앱 토큰은 변경되지 않습니다.</p></div>
        <button className="design-return-button" onClick={() => router.push("/home")}>실제 앱으로 돌아가기 ↗</button>
      </header>

      <div className="design-lab-layout">
        <aside className="design-token-panel">
          <div className="design-token-head"><div><small>LOCAL PREVIEW</small><h2>색상 코드</h2></div><button onClick={resetColors}>초기화</button></div>
          <div className="design-token-fields">
            {colorFields.map((field) => {
              const valid = isHex(drafts[field.key]);
              return (
                <label key={field.key} className="design-token-field">
                  <span className="design-token-swatch" style={{ background: colors[field.key] }}><input type="color" value={colors[field.key]} onChange={(event) => updateDraft(field.key, event.target.value)} aria-label={`${field.label} 색상 선택`} /></span>
                  <span><b>{field.label}</b><small>{field.description}</small><code>{field.token}</code></span>
                  <input className="design-hex-input" value={drafts[field.key]} maxLength={7} aria-invalid={!valid} onBlur={() => { if (!valid) setDrafts((current) => ({ ...current, [field.key]: colors[field.key] })); }} onChange={(event) => updateDraft(field.key, event.target.value)} aria-label={`${field.label} HEX 코드`} />
                </label>
              );
            })}
          </div>
          <section className="design-contrast-panel">
            <div><small>ACCESSIBILITY</small><h3>색상 대비</h3></div>
            {contrastChecks.map((check) => <p key={check.label}><span>{check.label}</span><b data-pass={check.value >= check.minimum}>{check.value.toFixed(2)} : 1 · {check.value >= check.minimum ? "통과" : "확인 필요"}</b></p>)}
          </section>
          <section className="design-placement-panel">
            <div><small>PLACEMENT RULES</small><h3>배치 원칙</h3></div>
            <p><i style={{ background: "#FFFDF8" }} /><span><b>따뜻한 카드가 중심</b><small>콘텐츠와 정보 묶음</small></span></p>
            <p><i style={{ background: colors.brand }} /><span><b>브랜드 그린은 행동에만</b><small>CTA, 링크, 진행 상태</small></span></p>
            <p><i style={{ background: `linear-gradient(135deg, ${colors.accent} 0 50%, ${colors.danger} 50%)` }} /><span><b>상태색은 분리</b><small>보상 신호와 오류 전용</small></span></p>
          </section>
          <button className="design-copy-button" onClick={copyTokens}>토큰 JSON 복사</button>
          {copyStatus && <p className="design-copy-status" role="status">{copyStatus}</p>}
        </aside>

        <section className="design-preview-area">
          <div className="design-preview-heading"><div><small>5 CORE SCREENS</small><h2>{selectedPreview === "all" ? "한 번에 비교하기" : `${visiblePreviews[0].title} 화면 확인하기`}</h2></div><p>따뜻한 종이색과 또렷한 테두리로 화면을 묶고, 입력한 색은 핵심 행동과 의미 있는 상태에만 반영됩니다.</p></div>
          <div className="design-view-controls" role="tablist" aria-label="미리보기 화면 선택">
            <button type="button" role="tab" aria-selected={selectedPreview === "all"} onClick={() => setSelectedPreview("all")}>전체 보기</button>
            {previews.map((preview) => (
              <button key={preview.key} type="button" role="tab" aria-selected={selectedPreview === preview.key} onClick={() => setSelectedPreview(preview.key)}>
                {preview.title}
              </button>
            ))}
          </div>
          <div className="design-preview-grid" data-view={selectedPreview === "all" ? "all" : "single"} style={previewStyle}>
            {visiblePreviews.map((preview) => (
              <PreviewFrame key={preview.key} index={preview.index} title={preview.title}>{preview.content}</PreviewFrame>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
