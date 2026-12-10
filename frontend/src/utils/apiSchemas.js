import { z } from 'zod';

// Zod's fast mode uses eval, which the site's security headers forbid
z.config({ jitless: true });

// What the API must return for pages to work. Extra fields are allowed.

const id = z.number().int().positive();
const slug = z.string().min(1);
const text = z.string().nullish();

const userEntryFields = {
  user_rating: z.number().min(0).max(5).nullish(),
  user_status: text,
  user_review: text,
};

const images = z
  .looseObject({
    jpg: z.looseObject({ large_image_url: text }).nullish(),
    webp: z.looseObject({ large_image_url: text }).nullish(),
  })
  .nullish();

const game = z.looseObject({ id, slug, name: z.string(), background_image: text });
const anime = z.looseObject({
  id,
  slug,
  title: z.string(),
  title_english: text,
  images,
  trailer: z.looseObject({ embed_url: text }).nullish(),
});

export const gameSchema = game;
export const animeSchema = anime;
export const topGamesSchema = z.array(z.looseObject({ game }));
export const topAnimeSchema = z.array(z.looseObject({ anime }));

export const gameSearchSchema = z.array(z.looseObject({ id, slug, name: z.string(), relevance: z.number() }));
export const animeSearchSchema = z.array(z.looseObject({ id, slug, title: z.string(), relevance: z.number() }));

export const userEntrySchema = z.object(userEntryFields);
export const userGamesSchema = z.array(game.extend(userEntryFields));
export const userAnimeSchema = z.array(anime.extend(userEntryFields));

const token = z.string().regex(/^[\w-]+\.[\w-]+\.[\w-]+$/);
export const sessionSchema = z.looseObject({ token });

const profileFields = { display_name: text, avatar_url: text, bio: text, location: text, website: text };
export const profileSchema = z.looseObject(profileFields);
export const profileUpdateSchema = z.looseObject({ ...profileFields, token });

/** Returns the data if it matches, otherwise throws. */
export const parseApi = (schema, data) => {
  const result = schema.safeParse(data);
  if (!result.success) {
    console.error('Unexpected API response:', result.error.issues.slice(0, 3));
    throw new Error('The server sent an unexpected response. Please try again later.');
  }
  return result.data;
};
