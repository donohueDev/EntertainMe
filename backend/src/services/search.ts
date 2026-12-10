import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';

const MAX_RESULTS = 10;
const MAX_QUERY_LENGTH = 100;

export interface GameSearchResult {
  id: number;
  slug: string;
  name: string;
  relevance: number;
}

export interface AnimeSearchResult {
  id: number;
  slug: string;
  title: string;
  relevance: number;
}

/** Cleans up a raw ?query= value. Returns '' when there is nothing to search for. */
export const normalizeSearchQuery = (raw: unknown): string =>
  typeof raw === 'string' ? raw.trim().toLowerCase().slice(0, MAX_QUERY_LENGTH) : '';

/**
 * How well a title matches: exact, then starts with, then a later word starts
 * with, then contains. The query is matched literally (no LIKE wildcards).
 */
const titleScore = (column: Prisma.Sql, query: string): Prisma.Sql => Prisma.sql`
  CASE
    WHEN lower(${column}) = ${query}::text THEN 100
    WHEN starts_with(lower(${column}), ${query}::text) THEN 80
    WHEN position(' ' || ${query}::text IN lower(${column})) > 0 THEN 60
    WHEN position(${query}::text IN lower(${column})) > 0 THEN 40
    ELSE 0
  END`;

// Ranking and limiting happen in the database, and only the fields the search
// page needs are returned: whole rows would be megabytes for short queries.

export const searchGameTitles = (query: string): Promise<GameSearchResult[]> =>
  prisma.$queryRaw<GameSearchResult[]>`
    SELECT id, slug, name, relevance
    FROM (
      SELECT id, slug, name, rawg_rating,
        GREATEST(
          ${titleScore(Prisma.sql`name`, query)},
          CASE WHEN position(${query}::text IN lower(slug)) > 0 THEN 20 ELSE 0 END
        ) AS relevance
      FROM "Game"
    ) AS scored
    WHERE relevance > 0
    ORDER BY relevance DESC, rawg_rating DESC NULLS LAST, name
    LIMIT ${MAX_RESULTS}`;

export const searchAnimeTitles = (query: string): Promise<AnimeSearchResult[]> =>
  prisma.$queryRaw<AnimeSearchResult[]>`
    SELECT id, slug, title, relevance
    FROM (
      SELECT id, slug, title, members,
        GREATEST(
          ${titleScore(Prisma.sql`title`, query)},
          ${titleScore(Prisma.sql`title_english`, query)},
          ${titleScore(Prisma.sql`title_japanese`, query)}
        ) AS relevance
      FROM "Anime"
    ) AS scored
    WHERE relevance > 0
    ORDER BY relevance DESC, members DESC NULLS LAST, title
    LIMIT ${MAX_RESULTS}`;
