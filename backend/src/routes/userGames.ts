import express from 'express';
import { userContentController } from '../controllers/userContentController';
import { authenticateUser, requireSameUser } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { gameRatingSchema } from '../validation/schemas';

const router = express.Router();

// Every collection route requires a logged-in user.
router.use(authenticateUser);

// Get games for the logged-in user
router.get('/:userId/games', requireSameUser, userContentController.getUserGames);

// Submit or update a rating (user comes from the token)
router.post('/ratings', validateBody(gameRatingSchema), userContentController.submitGameRating);

// Get a specific game's data for the logged-in user
router.get('/:userId/games/:gameId', requireSameUser, userContentController.getUserGame);

// Delete a game from the logged-in user's collection
router.delete('/:userId/games/:gameId', requireSameUser, userContentController.deleteUserGame);

export default router;
