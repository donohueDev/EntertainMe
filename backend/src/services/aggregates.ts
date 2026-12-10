import prisma from '../lib/prisma';

interface RatingRow {
  rating: number | null;
  status: string | null;
  review: string | null;
}

/** Average, count, per-score breakdown and per-status counts for a title. */
const summarize = (rows: RatingRow[]) => {
  const ratings = rows.map((r) => r.rating).filter((r): r is number => typeof r === 'number');
  const count = ratings.length;
  const average = count > 0 ? ratings.reduce((a, b) => a + b, 0) / count : 0;

  const breakdown: Record<string, number> = {};
  for (const r of ratings) {
    const key = r.toString();
    breakdown[key] = (breakdown[key] || 0) + 1;
  }

  const byStatus: Record<string, number> = {};
  for (const row of rows) {
    if (row.status) byStatus[row.status] = (byStatus[row.status] || 0) + 1;
  }

  const reviewCount = rows.filter((r) => r.review).length;

  return { average, count, breakdown, byStatus, reviewCount };
};

/** Recomputes a game's site-wide rating fields from all users' entries. */
export const recalculateGameAggregates = async (gameId: number): Promise<void> => {
  const rows = await prisma.userGame.findMany({
    where: { gameId },
    select: { rating: true, status: true, review: true },
  });
  const { average, count, breakdown, byStatus, reviewCount } = summarize(rows);

  await prisma.game.update({
    where: { id: gameId },
    data: {
      rating: average,
      ratings_count: count,
      ratings: breakdown,
      reviews_count: reviewCount,
      added: count,
      added_by_status: byStatus,
    },
  });
};

/** Recomputes an anime's site-wide rating fields from all users' entries. */
export const recalculateAnimeAggregates = async (animeId: number): Promise<void> => {
  const rows = await prisma.userAnime.findMany({
    where: { animeId },
    select: { rating: true, status: true, review: true },
  });
  const { average, count, breakdown, byStatus, reviewCount } = summarize(rows);

  await prisma.anime.update({
    where: { id: animeId },
    data: {
      site_rating: average,
      site_ratings_count: count,
      site_ratings: breakdown,
      site_reviews_count: reviewCount,
      site_added: count,
      site_added_by_status: byStatus,
    },
  });
};

/** Recomputes the cached review counts on the user row. */
export const updateUserReviewCounts = async (userId: number): Promise<void> => {
  const [gameReviewsCount, animeReviewsCount] = await Promise.all([
    prisma.userGame.count({ where: { userId, rating: { not: null } } }),
    prisma.userAnime.count({ where: { userId, rating: { not: null } } }),
  ]);

  await prisma.user.update({
    where: { id: userId },
    data: {
      game_reviews_count: gameReviewsCount,
      anime_reviews_count: animeReviewsCount,
      total_reviews_count: gameReviewsCount + animeReviewsCount,
    },
  });
};
