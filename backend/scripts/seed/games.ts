// Shared by seed.ts and catalog.ts.
import prisma from '../../src/lib/prisma';
import { saveRawgGame } from '../../src/controllers/gamesController';

export const inParallel = async <T>(items: T[], worker: (item: T) => Promise<unknown>, size = 5): Promise<void> => {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: size }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await worker(item);
    })
  );
};

/** Saves RAWG game details and returns how many could not be saved. */
export const saveGames = async (games: any[]): Promise<number> => {
  // Create shared rows up front so parallel game inserts never race on them.
  await prisma.esrbRating.createMany({
    data: games.filter((g) => g.esrb_rating).map(({ esrb_rating: r }) => ({ id: r.id, slug: r.slug, name: r.name })),
    skipDuplicates: true,
  });
  await prisma.platform.createMany({
    data: games.flatMap((g) => (g.platforms ?? []).map(({ platform: p }: any) => ({ id: p.id, slug: p.slug, name: p.name }))),
    skipDuplicates: true,
  });
  await prisma.tag.createMany({
    data: games.flatMap((g) => (g.tags ?? []).map((t: any) => ({ slug: t.slug, name: t.name }))),
    skipDuplicates: true,
  });
  // RAWG has tags that share a name but not a slug; only one of each can be stored.
  const slugs = new Set((await prisma.tag.findMany({ select: { slug: true } })).map((t) => t.slug));

  let failed = 0;
  await inParallel(games, async (game) => {
    try {
      const tags = new Map((game.tags ?? []).filter((t: any) => slugs.has(t.slug)).map((t: any) => [t.slug, t]));
      await saveRawgGame({ ...game, tags: [...tags.values()] as any });
    } catch (error) {
      failed++;
      console.error(`Could not save game ${game.name}:`, error instanceof Error ? error.message : error);
    }
  });
  return failed;
};
