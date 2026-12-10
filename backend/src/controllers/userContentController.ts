import { Request, Response } from 'express';
import prisma from '../lib/prisma';
import {
  recalculateGameAggregates,
  recalculateAnimeAggregates,
  updateUserReviewCounts,
} from '../services/aggregates';

// All handlers run behind authenticateUser, so req.user is always set; the
// :userId route param (when present) has already been checked against it by
// requireSameUser. The user ID always comes from the token, never the request.

interface GameRatingBody {
  gameId: number;
  rating?: number | null;
  status: string | null;
  review?: string | null;
}

interface AnimeRatingBody {
  animeId: number;
  rating?: number | null;
  status: string | null;
  review?: string | null;
}

const isNotFound = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error &&
  (error as { code?: string }).code === 'P2025';

const isUnknownTitle = (error: unknown) => (error as { code?: string } | null)?.code === 'P2003';

const parseId = (value: string): number | null => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

export const userContentController = {
  // ---------- Games ----------

  getUserGames: async (req: Request, res: Response) => {
    try {
      const userGames = await prisma.userGame.findMany({
        where: { userId: req.user!.id },
        include: { game: true },
      });

      res.status(200).json(
        userGames.map((ug) => ({
          ...ug.game,
          user_rating: ug.rating,
          user_status: ug.status,
          user_review: ug.review,
        }))
      );
    } catch (error) {
      console.error('Error retrieving games for user:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  },

  submitGameRating: async (req: Request<object, {}, GameRatingBody>, res: Response) => {
    const userId = req.user!.id;
    const { gameId, rating = null, status, review } = req.body;

    try {
      await prisma.userGame.upsert({
        where: { userId_gameId: { userId, gameId } },
        update: { rating, status, review },
        create: { userId, gameId, rating, status, review },
      });

      await updateUserReviewCounts(userId);
      await recalculateGameAggregates(gameId);

      res.status(200).json({ message: 'Rating submitted successfully' });
    } catch (error) {
      if (isUnknownTitle(error)) return res.status(404).json({ message: 'Game not found' });
      console.error('Error handling game rating:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  },

  getUserGame: async (req: Request, res: Response) => {
    const gameId = parseId(req.params.gameId);
    if (!gameId) return res.status(400).json({ message: 'Invalid game ID' });

    try {
      const userGame = await prisma.userGame.findUnique({
        where: { userId_gameId: { userId: req.user!.id, gameId } },
        select: { rating: true, status: true, review: true },
      });

      res.status(200).json({
        user_rating: userGame?.rating ?? null,
        user_status: userGame?.status ?? null,
        user_review: userGame?.review ?? null,
      });
    } catch (error) {
      console.error('Error retrieving game data for user:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  },

  deleteUserGame: async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const gameId = parseId(req.params.gameId);
    if (!gameId) return res.status(400).json({ message: 'Invalid game ID' });

    try {
      await prisma.userGame.delete({
        where: { userId_gameId: { userId, gameId } },
      });

      await updateUserReviewCounts(userId);
      await recalculateGameAggregates(gameId);

      res.status(200).json({ message: 'Game removed from collection successfully' });
    } catch (error) {
      if (isNotFound(error)) {
        return res.status(404).json({ message: 'Game not found in user collection' });
      }
      console.error('Error removing game from collection:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  },

  // ---------- Anime ----------

  getUserAnimes: async (req: Request, res: Response) => {
    try {
      const userAnime = await prisma.userAnime.findMany({
        where: { userId: req.user!.id },
        include: { anime: true },
      });

      res.status(200).json(
        userAnime.map((ua) => ({
          ...ua.anime,
          user_rating: ua.rating,
          user_status: ua.status,
          user_review: ua.review,
        }))
      );
    } catch (error) {
      console.error('Error retrieving user anime:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  },

  submitAnimeRating: async (req: Request<object, {}, AnimeRatingBody>, res: Response) => {
    const userId = req.user!.id;
    const { animeId, rating = null, status, review } = req.body;

    try {
      await prisma.userAnime.upsert({
        where: { userId_animeId: { userId, animeId } },
        update: { rating, status, review },
        create: { userId, animeId, rating, status, review },
      });

      await updateUserReviewCounts(userId);
      await recalculateAnimeAggregates(animeId);

      res.status(200).json({ message: 'Anime rating submitted successfully' });
    } catch (error) {
      if (isUnknownTitle(error)) return res.status(404).json({ message: 'Anime not found' });
      console.error('Error submitting anime rating:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  },

  getUserAnime: async (req: Request, res: Response) => {
    const animeId = parseId(req.params.animeId);
    if (!animeId) return res.status(400).json({ message: 'Invalid anime ID' });

    try {
      const userAnime = await prisma.userAnime.findUnique({
        where: { userId_animeId: { userId: req.user!.id, animeId } },
        select: { rating: true, status: true, review: true },
      });

      res.status(200).json({
        user_rating: userAnime?.rating ?? null,
        user_status: userAnime?.status ?? null,
        user_review: userAnime?.review ?? null,
      });
    } catch (error) {
      console.error('Error retrieving anime data for user:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  },

  deleteUserAnime: async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const animeId = parseId(req.params.animeId);
    if (!animeId) return res.status(400).json({ message: 'Invalid anime ID' });

    try {
      await prisma.userAnime.delete({
        where: { userId_animeId: { userId, animeId } },
      });

      await updateUserReviewCounts(userId);
      await recalculateAnimeAggregates(animeId);

      res.status(200).json({ message: 'Anime removed from collection successfully' });
    } catch (error) {
      if (isNotFound(error)) {
        return res.status(404).json({ message: 'Anime not found in user collection' });
      }
      console.error('Error removing anime from collection:', error);
      res.status(500).json({ message: 'Internal server error' });
    }
  },
};
