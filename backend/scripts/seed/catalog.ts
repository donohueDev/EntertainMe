// Adds the games and anime saved by "npm run seed:fetch" to any database,
// including production. Only inserts titles that are missing: existing titles,
// users and ratings are left alone. Requires --host=<database host> so it can
// never run against the wrong database by accident.
import prisma from '../../src/lib/prisma';
import { processAnimeData } from '../../src/controllers/animeController';
import { ANIME_DIR, GAMES_DIR, assertSeedData, jsonFiles, readJson, run } from './common';
import { inParallel, saveGames } from './games';

run(async () => {
  const host = new URL(process.env.DATABASE_URL ?? '').hostname;
  if (!process.argv.includes(`--host=${host}`)) {
    throw new Error(`DATABASE_URL points to "${host}". To add titles there, pass --host=${host}`);
  }
  assertSeedData();

  // Skip existing titles, so nothing already on the site changes.
  const existingIds = async (rows: Promise<{ api_source_id: string }[]>) =>
    new Set((await rows).map((r) => r.api_source_id));
  const haveGames = await existingIds(
    prisma.game.findMany({ where: { api_source: 'rawg' }, select: { api_source_id: true } })
  );
  const haveAnime = await existingIds(
    prisma.anime.findMany({ where: { api_source: 'jikan' }, select: { api_source_id: true } })
  );
  const games = jsonFiles(GAMES_DIR).map(readJson).filter((g) => !haveGames.has(String(g.id)));
  const anime = [
    ...new Map<string, any>(jsonFiles(ANIME_DIR).flatMap(readJson).map((a: any) => [String(a.mal_id), a])).values(),
  ].filter((a) => !haveAnime.has(String(a.mal_id)));
  const before = [await prisma.game.count(), await prisma.anime.count()];
  console.log(`Adding up to ${games.length} games and ${anime.length} anime to ${host}`);

  const log = console.log;
  console.log = () => {}; // the import code logs a line per title
  const failedGames = await saveGames(games);
  await inParallel(anime, processAnimeData);
  console.log = log;

  const after = [await prisma.game.count(), await prisma.anime.count()];
  console.log(`Games: ${before[0]} -> ${after[0]}. Anime: ${before[1]} -> ${after[1]}.`);
  if (failedGames) console.warn(`${failedGames} games could not be saved (see above).`);
});
