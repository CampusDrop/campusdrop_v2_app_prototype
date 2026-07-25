"use client";

import { useRouter } from "next/navigation";
import { themes, expeditions } from "@/lib/prototype/data";
import { DAILY_CHEST_LIMIT, getKoreanDateKey, hiddenArtifacts } from "@/lib/prototype/artifacts";
import { translate } from "@/lib/prototype/i18n";
import { getThemeRankings } from "@/lib/prototype/rankings";
import { useDemo } from "../DemoProvider";
import { ExpeditionCard, ThemeCard } from "../cards";
import { Progress, StateGate } from "../ui";

export function HomeScreen() {
  const router = useRouter();
  const { state } = useDemo();
  const todayKey = getKoreanDateKey();
  const chestCount = state.dailyChestDate === todayKey ? Math.min(state.dailyChestCount, DAILY_CHEST_LIMIT) : 0;
  const completedToday = chestCount >= DAILY_CHEST_LIMIT;
  const seasonComplete = hiddenArtifacts.every((artifact) => state.artifactIds.includes(artifact.id));
  const rankings = getThemeRankings(state.reviews, state.likedThemeIds);
  return (
    <div className="screen home-screen">
      <section className="home-greeting"><div><h1><span>{state.nickname}{state.language === "ko" ? "님" : ""}</span><span>{translate(state.language, "greeting")}</span></h1></div><button className="profile-chip" onClick={() => router.push("/my")}>🧭</button></section>
      <section className="level-strip"><div><span>Lv.{state.level}</span><div><b>{state.nickname}</b><small>{state.completed ? "다음 레벨까지 1,320 XP" : "다음 레벨까지 360 XP"}</small></div></div><Progress value={state.xp} max={1600} /></section>
      <button className="daily-home-banner" onClick={() => router.push("/expeditions")}>
        <span className="daily-home-icon">⌖<i /></span>
        <p><small>DAILY TREASURE · 오늘의 상자 {chestCount}/{DAILY_CHEST_LIMIT}</small><b>{seasonComplete ? "이번 테마의 모든 유물을 발견했어요" : completedToday ? "오늘의 탐사 루트를 완주했어요" : "캠퍼스에 보물상자가 나타났어요"}</b></p>
        <strong>{seasonComplete || completedToday ? "완료" : "탐사하기"} ›</strong>
      </button>
      <StateGate empty="오늘 추천할 테마가 없어요">
        {state.joined && <section className="scheduled-card"><div className="scheduled-label"><span>다음 탐험까지</span><b>D-2</b></div><h2>금요일 열쇠 원정대</h2><p>7월 24일 오후 6:30 · 제주몰빵 세종대점</p><div><button onClick={() => router.push("/expeditions/key-friday/chat")}>채팅방</button><button onClick={() => router.push("/expeditions/key-friday/meetup")}>약속 보기</button></div></section>}
        <section className="content-section theme-ranking-section">
          <div className="section-title">
            <div><p className="eyebrow">ROOM RANKING</p><h2>지금 인기 있는 방탈출</h2></div>
            <small>리뷰 · 좋아요 기준</small>
          </div>
          <div className="theme-ranking-list">
            {rankings.map(({ theme, rank, rating, reviewCount, likeCount }) => (
              <button key={theme.id} onClick={() => router.push(`/themes/${theme.id}`)} aria-label={`${rank}위 ${theme.title}, 평점 ${rating.toFixed(1)}점`}>
                <strong data-rank={rank}>{rank}</strong>
                <span style={{ "--ranking-theme-color": theme.color } as React.CSSProperties}>{theme.emoji}</span>
                <p><small>{rank === 1 ? "이번 주 가장 인기 있는 방" : theme.difficulty}</small><b>{theme.title}</b></p>
                <div><b>★ {rating.toFixed(1)}</b><small>리뷰 {reviewCount} · ♥ {likeCount}</small></div>
                <i>›</i>
              </button>
            ))}
          </div>
          <p className="ranking-rule">평균 평점 60% · 리뷰 참여도 15% · 좋아요 25%</p>
        </section>
        <section className="content-section"><div className="section-title"><div><p className="eyebrow">TODAY</p><h2>오늘 가능한 테마</h2></div><button onClick={() => router.push("/themes")}>전체 보기</button></div><div className="horizontal-list">{themes.slice(0, 2).map((theme) => <ThemeCard key={theme.id} theme={theme} compact />)}</div></section>
        <section className="content-section"><div className="section-title"><div><p className="eyebrow">MATCH</p><h2>나와 맞는 탐험대</h2></div><button onClick={() => router.push("/expeditions/teams")}>전체 보기</button></div><ExpeditionCard expedition={expeditions[0]} /></section>
        <button className="coupon-summary" onClick={() => router.push("/rewards")}><span>🎟️</span><div><small>사용 가능한 쿠폰</small><b>{state.coupon === "available" ? "제주몰빵 10% 할인" : "새 쿠폰이 없어요"}</b></div><i>›</i></button>
      </StateGate>
    </div>
  );
}
