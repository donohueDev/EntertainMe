import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const DATA_DIR = process.env.SEED_DATA_DIR
  ? path.resolve(process.env.SEED_DATA_DIR)
  : path.resolve(__dirname, '../../seed-data');
export const GAMES_DIR = path.join(DATA_DIR, 'games');
export const LISTS_DIR = path.join(DATA_DIR, 'game-lists');
export const ANIME_DIR = path.join(DATA_DIR, 'anime');

export const readJson = (file: string): any => JSON.parse(fs.readFileSync(file, 'utf8'));

/** Writes via a temp file so an interrupted run never leaves half a file behind. */
export const writeJson = (file: string, data: unknown): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(data));
  fs.renameSync(`${file}.tmp`, file);
};

/** All saved JSON files in a folder, in numeric order (2.json before 10.json). */
export const jsonFiles = (dir: string): string[] =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
        .map((f) => path.join(dir, f))
    : [];

/** Stops unless DATABASE_URL is a local database or the host named in DEV_DB_HOST. */
export const assertDevDatabase = (): void => {
  let host = '';
  try {
    host = new URL(process.env.DATABASE_URL ?? '').hostname;
  } catch {
    throw new Error('DATABASE_URL is missing or invalid in backend/.env.');
  }
  const allowed = ['localhost', '127.0.0.1', 'db', process.env.DEV_DB_HOST].filter(Boolean);
  if (process.env.NODE_ENV === 'production' || !allowed.includes(host)) {
    throw new Error(
      `Refusing to run: "${host}" is not a development database. ` +
        'Set DEV_DB_HOST in backend/.env to the host of your dev database.'
    );
  }
  console.log(`Database: ${host}`);
};

export const assertSeedData = (): void => {
  if (!jsonFiles(GAMES_DIR).length || !jsonFiles(ANIME_DIR).length) {
    throw new Error('No saved seed data. Run "npm run seed:fetch" first.');
  }
};

export const run = (main: () => Promise<void> | void): void => {
  Promise.resolve()
    .then(main)
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
};
