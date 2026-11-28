import express from 'express';
import { userContentController } from '../controllers/userContentController';
import { authenticateUser, requireSameUser } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { animeRatingSchema } from '../validation/schemas';

const router = express.Router();

// Every collection route requires a logged-in user.
router.use(authenticateUser);

// Get anime for the logged-in user
router.get('/:userId/anime', requireSameUser, userContentController.getUserAnimes);

// Submit or update a rating (user comes from the token)
router.post('/ratings', validateBody(animeRatingSchema), userContentController.submitAnimeRating);

// Get a specific anime from the logged-in user's collection
router.get('/:userId/anime/:animeId', requireSameUser, userContentController.getUserAnime);

// Delete an anime from the logged-in user's collection
router.delete('/:userId/anime/:animeId', requireSameUser, userContentController.deleteUserAnime);

export default router;
