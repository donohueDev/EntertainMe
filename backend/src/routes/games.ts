import express from 'express';
import { gamesController } from '../controllers/gamesController';
import { requireCronSecret } from '../middleware/requireCronSecret';

const router = express.Router();

// Maintenance: fetch and insert games from the RAWG API (cron secret in production)
router.post('/rawg-games', requireCronSecret, gamesController.loadGamesFromRawg);

// GET all games
router.get('/', gamesController.getAllGames);

// Get top 50 games
router.get('/top', gamesController.getTopGames);

// Search games by query
router.get('/search', gamesController.searchGames);

// GET game by slug
router.get('/:slug', gamesController.getGameBySlug);

// Maintenance: refresh top games (cron secret in production)
router.post('/update-top-games', requireCronSecret, gamesController.updateTopGames);

export default router;
