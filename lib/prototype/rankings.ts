import { themeReviews, themes } from "./data";
import type { Theme, ThemeReview } from "./types";

export type ThemeRanking = {
  theme: Theme;
  rank: number;
  rating: number;
  reviewCount: number;
  likeCount: number;
  score: number;
};

const RATING_WEIGHT = 60;
const REVIEW_COUNT_WEIGHT = 15;
const LIKE_WEIGHT = 25;

export function getThemeRankings(
  userReviews: ThemeReview[],
  likedThemeIds: string[],
): ThemeRanking[] {
  const reviews = [...userReviews, ...themeReviews];
  const stats = themes.map((theme) => {
    const themeReviewList = reviews.filter((review) => review.themeId === theme.id);
    const reviewCount = themeReviewList.length;
    const rating = reviewCount
      ? themeReviewList.reduce((sum, review) => sum + review.rating, 0) / reviewCount
      : 0;
    const likeCount = theme.likes + (likedThemeIds.includes(theme.id) ? 1 : 0);

    return { theme, rating, reviewCount, likeCount };
  });
  const maxReviewCount = Math.max(1, ...stats.map((item) => item.reviewCount));
  const maxLikeCount = Math.max(1, ...stats.map((item) => item.likeCount));

  return stats
    .map((item) => ({
      ...item,
      rank: 0,
      score:
        (item.rating / 5) * RATING_WEIGHT
        + (item.reviewCount / maxReviewCount) * REVIEW_COUNT_WEIGHT
        + (item.likeCount / maxLikeCount) * LIKE_WEIGHT,
    }))
    .sort((a, b) => b.score - a.score || b.likeCount - a.likeCount)
    .map((item, index) => ({ ...item, rank: index + 1 }));
}
