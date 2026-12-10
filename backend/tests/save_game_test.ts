import prisma from '../src/lib/prisma';
import { saveRawgGame } from '../src/controllers/gamesController';

jest.mock('../src/lib/prisma', () => ({ __esModule: true, default: { game: { upsert: jest.fn() } } }));

describe('saveRawgGame', () => {
  it('does not overwrite site ratings when a game is imported again', async () => {
    await saveRawgGame({ id: 1, slug: 'a-game', name: 'A Game', rating: 4.5 });
    const { update, create } = (prisma.game.upsert as jest.Mock).mock.calls[0][0];
    for (const field of ['rating', 'rating_top', 'ratings', 'ratings_count', 'reviews_count', 'added', 'added_by_status']) {
      expect(update).not.toHaveProperty(field);
    }
    expect(update.rawg_rating).toBe(4.5);
    expect(create.ratings_count).toBe(0);
  });
});
