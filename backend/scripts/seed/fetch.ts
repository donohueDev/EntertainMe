// Downloads raw RAWG and Tenrai (Jikan-compatible) responses to seed-data/. This is the only seed
// command that calls external APIs. Anything already saved is skipped, so it
// can be re-run after a failure. Delete seed-data/ to download fresh copies.
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { ANIME_DIR, GAMES_DIR, LISTS_DIR, readJson, run, writeJson } from './common';

const GAME_COUNT = Number(process.env.SEED_GAME_COUNT) || 100;
const GAME_PAGE_SIZE = 40;
const ANIME_PAGES = Number(process.env.SEED_ANIME_PAGES) || 8; // 25 per page
const MAX_ATTEMPTS = 3;

let calls = 0;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const get = async (url: string, params: Record<string, unknown>, pauseMs: number): Promise<any> => {
  for (let attempt = 1; ; attempt++) {
    calls++;
    try {
      const { data } = await axios.get(url, { params, timeout: 30000 });
      await sleep(pauseMs);
      return data;
    } catch (error) {
      // Axios errors hold the request params (and so the API key): never log them whole.
      const status: number | undefined = (error as any)?.response?.status;
      const reason = status ? `HTTP ${status}` : error instanceof Error ? error.message : 'unknown error';
      const retryable = !status || status === 429 || status >= 500;
      if (!retryable || attempt >= MAX_ATTEMPTS) {
        throw new Error(`${url} failed: ${reason}. Saved files are kept; re-run to resume.`);
      }
      console.warn(`${url}: ${reason}, retrying`);
      await sleep(5000 * attempt);
    }
  }
};

const fetchGames = async (): Promise<void> => {
  const ids: number[] = [];
  for (let page = 1; ids.length < GAME_COUNT; page++) {
    const file = path.join(LISTS_DIR, `${page}.json`);
    if (!fs.existsSync(file)) {
      const data = await get('https://api.rawg.io/api/games', {
        key: process.env.RAWG_API_KEY,
        page,
        page_size: GAME_PAGE_SIZE,
        ordering: '-ratings_count',
        exclude_additions: true,
      }, 250);
      // Only the IDs: RAWG's "next" link contains the API key.
      writeJson(file, data.results.map((g: any) => g.id));
    }
    const pageIds: number[] = readJson(file);
    if (!pageIds.length) break;
    ids.push(...pageIds);
  }

  const wanted = ids.slice(0, GAME_COUNT);
  for (const [i, id] of wanted.entries()) {
    const file = path.join(GAMES_DIR, `${id}.json`);
    if (fs.existsSync(file)) continue;
    writeJson(file, await get(`https://api.rawg.io/api/games/${id}`, { key: process.env.RAWG_API_KEY }, 250));
    if ((i + 1) % 25 === 0) console.log(`Games: ${i + 1}/${wanted.length}`);
  }
};

const fetchAnime = async (): Promise<void> => {
  for (let page = 1; page <= ANIME_PAGES; page++) {
    const file = path.join(ANIME_DIR, `${page}.json`);
    if (fs.existsSync(file)) continue;
    const data = await get('https://api.tenrai.org/v1/anime', {
      page, limit: 25, order_by: 'members', sort: 'desc', sfw: true,
    }, 1200);
    writeJson(file, data.data);
    console.log(`Anime pages: ${page}/${ANIME_PAGES}`);
  }
};

run(async () => {
  if (!process.env.RAWG_API_KEY) throw new Error('RAWG_API_KEY is not set in backend/.env.');
  try {
    await fetchAnime();
    await fetchGames();
    console.log('Seed data is ready.');
  } finally {
    console.log(`External API calls made: ${calls}`);
  }
});
