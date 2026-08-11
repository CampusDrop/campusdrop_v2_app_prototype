"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createHomeThemeReviewRepository, FeatureApiError, type FeatureLocale, type HomeSummary, type HomeThemeReviewRepository, type PublicTheme } from "@/lib/features/homeThemeReviewRepository";
import { useApiFoundation } from "../ApiFoundationProvider";
import { Progress, Tag } from "../ui";

type HomeScreenProps = { repository?: HomeThemeReviewRepository; locale?: FeatureLocale };

function detectedLocale(): FeatureLocale {
  if (typeof navigator === "undefined") return "ko";
  const locale = navigator.language.toLowerCase();
  if (locale.startsWith("zh")) return "zh";
  if (locale.startsWith("ja")) return "ja";
  if (locale.startsWith("en")) return "en";
  return "ko";
}

function requestMessage(error: unknown) {
  if (error instanceof FeatureApiError) {
    if (error.status === 401) return "Sign in to see your home summary.";
    if (error.status === 422) return "This language is not available. Please choose another language.";
  }
  return "We could not load your home right now. Please try again.";
}

function ThemeRow({ theme, onOpen }: { theme: PublicTheme; onOpen: () => void }) {
  return <button className="theme-card" onClick={onOpen}>
    <div className="theme-art"><Image src={theme.image.imageUrl} alt={theme.image.altText} width={160} height={110} unoptimized /></div>
    <div className="theme-copy">
      <div>{theme.availability && <Tag tone={theme.availability.status === "AVAILABLE" ? "brand" : "neutral"}>{theme.availability.displaySchedule}</Tag>}{theme.labels.map((label) => <Tag key={label}>{label}</Tag>)}</div>
      <h3>{theme.title}</h3><p>{theme.summary}</p>
      <div className="theme-rating"><b>{theme.averageRating === null ? "—" : `★ ${theme.averageRating.toFixed(1)}`}</b><span>Reviews {theme.reviewCount}</span><span>♥ {theme.likeCount}</span></div>
      <small>{theme.difficulty} · {Math.ceil(theme.estimatedSeconds / 60)} min · up to {theme.maxPlayers}</small>
    </div>
  </button>;
}

export function HomeScreen({ repository, locale = detectedLocale() }: HomeScreenProps) {
  const router = useRouter();
  const { client } = useApiFoundation();
  const api = useMemo(() => repository ?? createHomeThemeReviewRepository(client), [client, repository]);
  const [home, setHome] = useState<HomeSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.getHome(locale).then((data) => { if (active) setHome(data); }).catch((reason: unknown) => { if (active) setError(requestMessage(reason)); });
    return () => { active = false; };
  }, [api, locale]);

  if (error) return <div className="center-screen"><b className="empty-icon">!</b><h1>{error}</h1><button className="primary" onClick={() => { setError(null); api.getHome(locale).then(setHome).catch((reason: unknown) => setError(requestMessage(reason))); }}>Try again</button></div>;
  if (!home) return <div className="center-screen"><p>Loading your home…</p></div>;

  const { viewer, dailyExploration, coupons } = home;
  const nextLevel = viewer.nextLevelXp;
  return <div className="screen home-screen">
    <section className="home-greeting"><div><h1><span>{viewer.displayName ?? "CampusDrop"}</span><span>{viewer.schoolVerified ? "Welcome back" : "Verify your school to unlock community features"}</span></h1></div><button className="profile-chip" onClick={() => router.push("/my")} aria-label="My profile">{viewer.avatarUrl ? <Image src={viewer.avatarUrl} alt="" width={32} height={32} unoptimized /> : "•"}</button></section>
    <section className="level-strip"><div><span>Lv.{viewer.level}</span><div><b>{viewer.levelTitle}</b><small>{nextLevel === null ? "Highest level reached" : `${Math.max(0, nextLevel - viewer.xpTotal)} XP to next level`}</small></div></div><Progress value={viewer.xpTotal} max={nextLevel ?? Math.max(viewer.xpTotal, 1)} /></section>
    {dailyExploration && <button className="daily-home-banner" onClick={() => router.push("/daily")}><span className="daily-home-icon">⌖</span><p><small>DAILY EXPLORATION</small><b>{dailyExploration.currentTargetOrder === null ? `${dailyExploration.targetCount} available today` : `${dailyExploration.currentTargetOrder}/${dailyExploration.targetCount} in progress`}</b></p><strong>View ›</strong></button>}
    <section className="content-section theme-ranking-section"><div className="section-title"><div><p className="eyebrow">RANKING</p><h2>Popular themes</h2></div></div><div className="theme-ranking-list">{home.rankedThemes.map((theme, index) => <button key={theme.id} onClick={() => router.push(`/themes/${theme.id}`)} aria-label={`${index + 1}. ${theme.title}`}><strong data-rank={index + 1}>{index + 1}</strong><Image src={theme.image.imageUrl} alt={theme.image.altText} width={56} height={56} unoptimized /><p><b>{theme.title}</b><small>{theme.summary}</small></p><div><b>{theme.averageRating === null ? "—" : `★ ${theme.averageRating.toFixed(1)}`}</b><small>Reviews {theme.reviewCount} · ♥ {theme.likeCount}</small></div><i>›</i></button>)}</div></section>
    <section className="content-section"><div className="section-title"><div><p className="eyebrow">AVAILABLE</p><h2>Available now</h2></div><button onClick={() => router.push("/themes")}>See all</button></div><div className="horizontal-list">{home.availableThemes.map((theme) => <ThemeRow key={theme.id} theme={theme} onOpen={() => router.push(`/themes/${theme.id}`)} />)}</div></section>
    {home.compatibleExpeditions.length > 0 && <section className="content-section"><div className="section-title"><div><p className="eyebrow">EXPEDITIONS</p><h2>Compatible expeditions</h2></div></div>{home.compatibleExpeditions.map((expedition) => <button className="expedition-card" key={expedition.id} onClick={() => router.push(`/expeditions/${expedition.id}`)}><div className="expedition-top"><Tag tone="mint">{expedition.memberCount}/{expedition.maxMembers}</Tag><small>{expedition.scheduledState}</small></div><h3>{expedition.title}</h3><p>{expedition.theme.title}</p></button>)}</section>}
    <button className="coupon-summary" onClick={() => router.push("/rewards")}><span>🎟️</span><div><small>Available personal coupons</small><b>{coupons.featuredAvailableCoupon ? `${coupons.featuredAvailableCoupon.benefitType} ${coupons.featuredAvailableCoupon.benefitValue}` : "No available coupon"}</b></div><i>{coupons.availableCount} ›</i></button>
  </div>;
}
