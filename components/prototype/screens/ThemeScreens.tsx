"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { createHomeThemeReviewRepository, FeatureApiError, type FeatureLocale, type HomeThemeReviewRepository, type PublicTheme, type ThemeListOptions } from "@/lib/features/homeThemeReviewRepository";
import { useApiFoundation } from "../ApiFoundationProvider";
import { Tag } from "../ui";

type ThemeScreenProps = { repository?: HomeThemeReviewRepository; locale?: FeatureLocale };

function detectedLocale(): FeatureLocale {
  if (typeof navigator === "undefined") return "ko";
  const language = navigator.language.toLowerCase();
  return language.startsWith("zh") ? "zh" : language.startsWith("ja") ? "ja" : language.startsWith("en") ? "en" : "ko";
}

function errorMessage(error: unknown, action = "load themes") {
  if (error instanceof FeatureApiError) {
    if (error.status === 401) return "Please sign in to continue.";
    if (error.status === 403) return "School verification is required for this action.";
    if (error.status === 409) return "This action is unavailable because of your completion or duplicate state.";
    if (error.status === 422) return "The request is invalid for the selected language or input.";
  }
  return `We could not ${action}. Please try again.`;
}

function ThemeCard({ theme, onOpen }: { theme: PublicTheme; onOpen: () => void }) {
  return <button className="theme-card" onClick={onOpen}>
    <div className="theme-art"><Image src={theme.image.imageUrl} alt={theme.image.altText} width={160} height={110} unoptimized /></div>
    <div className="theme-copy"><div>{theme.availability && <Tag tone={theme.availability.status === "AVAILABLE" ? "brand" : "neutral"}>{theme.availability.displaySchedule}</Tag>}{theme.labels.map((label) => <Tag key={label}>{label}</Tag>)}</div><h3>{theme.title}</h3><p>{theme.summary}</p><div className="theme-rating" aria-label={`Rating ${theme.averageRating ?? "not yet rated"}, ${theme.reviewCount} reviews, ${theme.likeCount} likes`}><b>{theme.averageRating === null ? "No ratings" : `★ ${theme.averageRating.toFixed(1)}`}</b><span>Reviews {theme.reviewCount}</span><span>♥ {theme.likeCount}</span></div><small>{theme.difficulty} · {Math.ceil(theme.estimatedSeconds / 60)} min · up to {theme.maxPlayers}</small></div>
  </button>;
}

export function ThemeListScreen({ repository, locale = detectedLocale() }: ThemeScreenProps) {
  const router = useRouter();
  const { client } = useApiFoundation();
  const api = useMemo(() => repository ?? createHomeThemeReviewRepository(client), [client, repository]);
  const [themes, setThemes] = useState<PublicTheme[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [bookmarksOnly, setBookmarksOnly] = useState(false);
  const [availability, setAvailability] = useState<"" | "AVAILABLE" | "CLOSED">("");
  const [sort, setSort] = useState<ThemeListOptions["sort"]>("POPULAR");
  const [category, setCategory] = useState("");
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    let active = true;
    const load = bookmarksOnly ? api.listBookmarks(locale) : api.listThemes({ locale, availability: availability || undefined, category: category || undefined, sort, completed: completed || undefined });
    load.then((data) => { if (active) { setThemes(data); setError(null); } }).catch((reason: unknown) => { if (active) setError(errorMessage(reason)); });
    return () => { active = false; };
  }, [api, availability, bookmarksOnly, category, completed, locale, sort]);

  return <div className="screen"><section className="screen-intro"><p className="eyebrow">ESCAPE THEMES</p><h1>Explore published themes</h1><p>Only pre-play marketing information is shown here.</p></section>
    <div className="filter-row"><button data-active={!bookmarksOnly} onClick={() => setBookmarksOnly(false)}>All themes</button><button data-active={bookmarksOnly} onClick={() => setBookmarksOnly(true)}>My bookmarks</button><select aria-label="Availability" value={availability} disabled={bookmarksOnly} onChange={(event) => setAvailability(event.target.value as "" | "AVAILABLE" | "CLOSED")}><option value="">All hours</option><option value="AVAILABLE">Available</option><option value="CLOSED">Closed</option></select><select aria-label="Sort themes" value={sort} disabled={bookmarksOnly} onChange={(event) => setSort(event.target.value as ThemeListOptions["sort"])}><option value="POPULAR">Popular</option><option value="RATING">Rating</option><option value="NEWEST">Newest</option><option value="TITLE">Title</option></select><input aria-label="Category code" value={category} disabled={bookmarksOnly} onChange={(event) => setCategory(event.target.value)} placeholder="Category code" /><label><input type="checkbox" checked={completed} disabled={bookmarksOnly} onChange={(event) => setCompleted(event.target.checked)} /> Completed</label></div>
    {error ? <div className="state-card"><b>!</b><h3>{error}</h3></div> : themes.length === 0 ? <div className="state-card"><b>○</b><h3>No themes match these filters.</h3></div> : <div className="theme-list">{themes.map((theme) => <ThemeCard key={theme.id} theme={theme} onOpen={() => router.push(`/themes/${theme.id}`)} />)}</div>}
  </div>;
}

export function ThemeDetailScreen({ repository, locale = detectedLocale() }: ThemeScreenProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { client } = useApiFoundation();
  const api = useMemo(() => repository ?? createHomeThemeReviewRepository(client), [client, repository]);
  const themeId = pathname.split("/")[2] ?? "";
  const [theme, setTheme] = useState<PublicTheme | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.getTheme(themeId, locale).then((data) => { if (active) setTheme(data); }).catch((reason: unknown) => { if (active) setMessage(errorMessage(reason, "load this theme")); });
    return () => { active = false; };
  }, [api, locale, themeId]);

  async function setPreference(kind: "like" | "bookmark") {
    if (!theme) return;
    try {
      if (kind === "like") {
        const result = await api.setLike(theme.id, !theme.likedByMe);
        setTheme({ ...theme, likedByMe: result.enabled, likeCount: result.likeCount ?? theme.likeCount });
      } else {
        const result = await api.setBookmark(theme.id, !theme.bookmarkedByMe);
        setTheme({ ...theme, bookmarkedByMe: result.enabled });
      }
      setMessage(null);
    } catch (reason) { setMessage(errorMessage(reason, `update your ${kind}`)); }
  }

  if (!theme) return <div className="center-screen"><p>{message ?? "Loading theme…"}</p></div>;
  return <div className="detail-screen">
    <div className="detail-hero"><Image src={theme.image.imageUrl} alt={theme.image.altText} width={640} height={360} unoptimized /><div>{theme.availability && <Tag tone={theme.availability.status === "AVAILABLE" ? "brand" : "neutral"}>{theme.availability.displaySchedule}</Tag>}<h1>{theme.title}</h1><p>{theme.summary}</p></div></div>
    <section className="detail-body"><div className="stat-grid"><div><small>Difficulty</small><b>{theme.difficulty}</b></div><div><small>Estimated time</small><b>{Math.ceil(theme.estimatedSeconds / 60)} min</b></div><div><small>Players</small><b>Up to {theme.maxPlayers}</b></div></div>
      <h2>About this theme</h2><p>{theme.description}</p>
      {theme.itinerary && <><h2>Itinerary</h2><p>{theme.itinerary}</p></>}
      {theme.safetyNote && <div className="notice-card">{theme.safetyNote}</div>}
      <button className="theme-like-button" data-liked={theme.likedByMe} aria-pressed={theme.likedByMe} onClick={() => setPreference("like")}><span>{theme.likedByMe ? "♥" : "♡"}</span><p><b>Likes {theme.likeCount}</b><small>Your personal like is saved to your account.</small></p><strong>{theme.likedByMe ? "Liked" : "Like"}</strong></button>
      <button className="theme-like-button" data-liked={theme.bookmarkedByMe} aria-pressed={theme.bookmarkedByMe} onClick={() => setPreference("bookmark")}><span>{theme.bookmarkedByMe ? "★" : "☆"}</span><p><b>Bookmark</b><small>Bookmarks are private and their total is never shown.</small></p><strong>{theme.bookmarkedByMe ? "Saved" : "Save"}</strong></button>
      <button className="theme-review-preview" onClick={() => router.push(`/themes/${theme.id}/reviews`)}><span><b>{theme.averageRating === null ? "—" : theme.averageRating.toFixed(1)}</b></span><p><b>{theme.reviewCount} reviews</b><small>Read verified-player reviews</small></p><strong>›</strong></button>
      {message && <p role="status">{message}</p>}
    </section>
  </div>;
}
