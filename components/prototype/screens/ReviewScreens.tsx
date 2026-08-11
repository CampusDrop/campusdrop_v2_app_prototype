"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { createHomeThemeReviewRepository, FeatureApiError, type HomeThemeReviewRepository, type ThemeReview } from "@/lib/features/homeThemeReviewRepository";
import { useApiFoundation } from "../ApiFoundationProvider";
import { Tag } from "../ui";

type ReviewScreenProps = { repository?: HomeThemeReviewRepository };

function reviewMessage(error: unknown, write = false) {
  if (error instanceof FeatureApiError) {
    if (error.status === 401) return "Please sign in to read or write reviews.";
    if (error.status === 403) return "School verification is required. Complete verification to access reviews.";
    if (error.status === 409 && write) return "Only one review is allowed after completing this theme. Your review could not be submitted.";
    if (error.status === 409) return "This review is not available for your completion state.";
    if (error.status === 422) return "Please check the rating and review text, then try again.";
  }
  return write ? "We could not submit your review. Please try again." : "We could not load reviews. Please try again.";
}

function themeIdFromPath(pathname: string) { return pathname.split("/")[2] ?? ""; }

function ReviewCard({ review }: { review: ThemeReview }) {
  const protectedSpoiler = review.containsSpoilers && review.spoilerProtected;
  return <article className="review-card"><header>{review.author.avatarUrl ? <Image src={review.author.avatarUrl} alt="" width={32} height={32} unoptimized /> : <span aria-hidden>•</span>}<p><b>{review.author.displayName ?? "CampusDrop member"}</b><small>{review.createdAt}{review.contentLocale ? ` · ${review.contentLocale}` : ""}</small></p><strong aria-label={`${review.rating} out of 5 stars`}>{"★".repeat(review.rating)}</strong></header><p data-hidden={protectedSpoiler}>{protectedSpoiler ? "This review is protected because it contains spoilers." : review.body}</p>{review.containsSpoilers && <Tag>Contains spoilers</Tag>}{review.reactionCount > 0 && <small>Reactions {review.reactionCount}</small>}</article>;
}

export function ReviewListScreen({ repository }: ReviewScreenProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { client } = useApiFoundation();
  const api = useMemo(() => repository ?? createHomeThemeReviewRepository(client), [client, repository]);
  const themeId = themeIdFromPath(pathname);
  const [reviews, setReviews] = useState<ThemeReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.listReviews(themeId).then((data) => { if (active) setReviews(data); }).catch((reason: unknown) => { if (active) setError(reviewMessage(reason)); });
    return () => { active = false; };
  }, [api, themeId]);

  if (error) return <div className="center-screen"><b className="empty-icon">!</b><h1>{error}</h1></div>;
  if (!reviews) return <div className="center-screen"><p>Loading reviews…</p></div>;
  const average = reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : null;
  return <div className="screen review-screen"><section className="review-summary"><div><p><small>Theme reviews</small><b>{average === null ? "—" : average.toFixed(1)}</b><i>{average === null ? "No ratings yet" : "★".repeat(Math.round(average))}</i></p></div><small>{reviews.length} verified-player reviews. Posts remain in their original language.</small><button className="primary" onClick={() => router.push(`/themes/${themeId}/reviews/new`)}>Write a review</button></section><div className="review-list">{reviews.map((review) => <ReviewCard key={review.id} review={review} />)}</div></div>;
}

export function ReviewWriteScreen({ repository }: ReviewScreenProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { client } = useApiFoundation();
  const api = useMemo(() => repository ?? createHomeThemeReviewRepository(client), [client, repository]);
  const themeId = themeIdFromPath(pathname);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [containsSpoilers, setContainsSpoilers] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (!rating || !body.trim() || submitting) return;
    setSubmitting(true); setMessage(null);
    try {
      await api.createReview(themeId, { rating, body: body.trim(), containsSpoilers });
      router.replace(`/themes/${themeId}/reviews`);
    } catch (reason) { setMessage(reviewMessage(reason, true)); }
    finally { setSubmitting(false); }
  }

  return <section className="form-screen review-form"><div><p className="step-label">YOUR REVIEW</p><h1>How was the theme?</h1><p>Reviews are published in the language you write; CampusDrop does not translate UGC automatically.</p></div><fieldset className="rating-picker"><legend>Choose a rating</legend><div>{[1, 2, 3, 4, 5].map((score) => <button type="button" key={score} data-selected={score <= rating} aria-label={`${score} stars`} onClick={() => setRating(score)}>★</button>)}</div></fieldset><label>Review<textarea rows={6} maxLength={2000} value={body} onChange={(event) => setBody(event.target.value)} placeholder="Share your experience without giving away answers, clues, or locations." /><small>{body.length}/2000</small></label><label className="spoiler-check"><input type="checkbox" checked={containsSpoilers} onChange={(event) => setContainsSpoilers(event.target.checked)} /><span><b>This contains spoilers</b><small>Spoiler protection is enforced by the server for people who have not completed the theme.</small></span></label><div className="notice-card">Do not include answers, clue locations, gameplay assets, or validation details.</div>{message && <p role="status">{message}</p>}<button className="primary bottom-action" disabled={!rating || !body.trim() || submitting} onClick={submit}>{submitting ? "Submitting…" : "Submit review"}</button></section>;
}
