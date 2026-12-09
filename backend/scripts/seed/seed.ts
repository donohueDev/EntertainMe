// Fills the dev database from the files saved by "npm run seed:fetch", plus
// made-up users and ratings. Makes no external API calls; safe to re-run.
import bcrypt from 'bcrypt';
import prisma from '../../src/lib/prisma';
import { processAnimeData } from '../../src/controllers/animeController';
import { saveRawgGame } from '../../src/controllers/gamesController';
import {
  recalculateAnimeAggregates,
  recalculateGameAggregates,
  updateUserReviewCounts,
} from '../../src/services/aggregates';
import { ANIME_DIR, GAMES_DIR, assertDevDatabase, assertSeedData, jsonFiles, readJson, run } from './common';

// Development-only logins. Usernames must be letters and numbers.
const USERNAMES = ['devuser', 'alice1', 'bob2', 'carol3', 'dave4', 'erin5', 'frank6', 'grace7'];
const PASSWORD = 'Password1!';

// Fixed-seed random numbers, so every rebuild produces the same ratings.
let state = 42;
const random = (): number => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};

const inParallel = async <T>(items: T[], worker: (item: T) => Promise<unknown>, size = 5): Promise<void> => {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: size }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await worker(item);
    })
  );
};

const seedGames = async (): Promise<number> => {
  const games = jsonFiles(GAMES_DIR).map(readJson);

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

const seedUsers = async (): Promise<number[]> => {
  const password = await bcrypt.hash(PASSWORD, 10);
  const ids: number[] = [];
  for (const username of USERNAMES) {
    const data = { email: `${username}@example.com`, password, email_verified: true, display_name: `Test ${username}` };
    const user = await prisma.user.upsert({ where: { username }, update: data, create: { username, ...data } });
    ids.push(user.id);
  }
  return ids;
};

/** Picks a status, with a 1-5 rating unless the title is only planned. */
const randomEntry = (active: string) => {
  const status = [active, 'planned', 'completed', 'completed', 'dropped'][Math.floor(random() * 5)];
  return { status, rating: status === 'planned' ? null : 1 + Math.floor(random() * 5) };
};

const seedRatings = async (userIds: number[], gameIds: number[], animeIds: number[]): Promise<void> => {
  await prisma.userGame.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.userAnime.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.userGame.createMany({
    data: userIds.flatMap((userId) =>
      gameIds.filter(() => random() < 0.25).map((gameId) => ({ userId, gameId, ...randomEntry('playing') }))),
  });
  await prisma.userAnime.createMany({
    data: userIds.flatMap((userId) =>
      animeIds.filter(() => random() < 0.25).map((animeId) => ({ userId, animeId, ...randomEntry('watching') }))),
  });
  await inParallel(gameIds, recalculateGameAggregates);
  await inParallel(animeIds, recalculateAnimeAggregates);
  await inParallel(userIds, updateUserReviewCounts);
};

const seedTopLists = async (): Promise<void> => {
  const games = await prisma.game.findMany({
    where: { rawg_rating: { not: null }, adultContent: null },
    orderBy: [{ rawg_rating: 'desc' }, { id: 'asc' }],
    take: 100, // the home page shows a top 100
  });
  const anime = await prisma.anime.findMany({
    where: { popularity: { not: null }, adult: false },
    orderBy: [{ popularity: 'asc' }, { id: 'asc' }],
    take: 100, // the home page shows a top 100
  });
  await prisma.$transaction([
    prisma.top50Games.deleteMany(),
    prisma.top50Games.createMany({ data: games.map((g, i) => ({ game_id: g.id, rank: i + 1, value: g.rawg_rating })) }),
    prisma.top50Anime.deleteMany(),
    prisma.top50Anime.createMany({ data: anime.map((a, i) => ({ anime_id: a.id, rank: i + 1, value: a.score })) }),
  ]);
};

run(async () => {
  assertDevDatabase();
  assertSeedData();

  // The import code logs a line per title; silence it for seeding.
  const log = console.log;
  console.log = () => {};
  const failedGames = await seedGames();
  await inParallel(jsonFiles(ANIME_DIR).flatMap(readJson), processAnimeData);
  console.log = log;

  const order = { orderBy: { api_source_id: 'asc' as const }, select: { id: true } };
  const gameIds = (await prisma.game.findMany(order)).map((g) => g.id);
  const animeIds = (await prisma.anime.findMany(order)).map((a) => a.id);
  const userIds = await seedUsers();
  await seedRatings(userIds, gameIds, animeIds);
  await seedTopLists();

  console.log(`Seeded ${gameIds.length} games, ${animeIds.length} anime and ${userIds.length} users.`);
  console.log(`Log in as "${USERNAMES[0]}" with password "${PASSWORD}".`);
  if (failedGames) throw new Error(`${failedGames} games could not be saved (see above).`);
});
