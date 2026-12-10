import { z } from 'zod';

// Shapes of the responses we use from other APIs. Only what the code relies on
// is checked, and unknown fields are allowed, so harmless API additions don't
// break imports.

const id = z.number().int().positive();
const text = z.string().nullish();
const num = z.number().nullish();
const httpUrl = z.string().regex(/^https?:\/\//i).nullish();

export const turnstileSchema = z.object({
  success: z.boolean(),
  'error-codes': z.array(z.string()).optional(),
});

export const googleTokenSchema = z.object({ access_token: z.string().min(1) });

export const googleUserSchema = z.object({
  email: z.string().email().transform((e) => e.toLowerCase()),
  verified_email: z.boolean(),
  picture: z.string().startsWith('https://').optional().catch(undefined),
});

export const rawgListSchema = z.object({
  results: z.array(
    z.looseObject({ id, slug: z.string().min(1), name: z.string().min(1), rating: num, metacritic: num })
  ),
});

const named = { id, slug: z.string().min(1), name: z.string().min(1) };

export const rawgGameSchema = z.looseObject({
  ...named,
  released: text,
  tba: z.boolean().nullish(),
  background_image: httpUrl,
  rating: num,
  metacritic: num,
  playtime: num,
  updated: text,
  description_raw: text,
  esrb_rating: z.looseObject(named).nullish(),
  tags: z.array(z.looseObject(named)).nullish(),
  platforms: z.array(z.looseObject({ platform: z.looseObject(named) })).nullish(),
});

export const animeListSchema = z.object({
  data: z.array(
    z.looseObject({
      mal_id: id,
      title: z.string().min(1),
      url: httpUrl,
      type: text,
      synopsis: text,
      status: text,
      airing: z.boolean(),
      approved: z.boolean(),
      episodes: num,
      score: num,
      members: num,
      title_synonyms: z.array(z.string()).nullish(),
    })
  ),
  pagination: z.looseObject({ has_next_page: z.boolean() }).optional(),
});
