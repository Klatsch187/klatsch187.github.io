/**
 * Content collections: plain Markdown files, checked against a schema at build
 * time so a typo fails with a clear message. `draft: true` hides an entry.
 */
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';
import { isLocked } from './lib/film-lock.js';

const reviews = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/reviews' }),
  schema: z.object({
    title: z.string(),
    // Author, director, maker ...
    by: z.string().optional(),
    // Free-form, but reuse existing values to keep the filter list tidy.
    category: z.string(),
    // 0 to 5, halves allowed (e.g. 4.5).
    rating: z.number().min(0).max(5).multipleOf(0.5),
    date: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    // Optional root-relative image path, e.g. '/images/reviews/foo.jpg'.
    image: z.string().optional(),
    summary: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      summary: z.string(),
      // Lower numbers come first.
      order: z.number().default(100),
      year: z.string(),
      status: z.string().optional(),
      image: image().optional(),
      imageAlt: z.string().optional(),
      built: z.array(z.string()).default([]),
      links: z.array(z.object({ label: z.string(), url: z.string() })).default([]),
      draft: z.boolean().default(false),
    }),
});

const trips = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/trips' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      // ISO alpha-3 code from countries-visited.json: the story shows on that page.
      country: z.string().length(3),
      // Newest first if a country has several stories.
      year: z.number().int().optional(),
      photos: z.array(z.object({ src: image(), alt: z.string() })).default([]),
      videos: z.array(z.object({
        // The locked address of a YouTube film, made by `npm run lock:films`.
        url: z.string().refine(isLocked, 'This address is not locked. Run: npm run lock:films'),
        // Shorts are filmed upright.
        tall: z.boolean().default(false),
        title: z.string(),
        // Optional sentence next to the title.
        text: z.string().optional(),
        // Minutes and seconds, e.g. 6:51.
        length: z.union([z.string(), z.number()]).optional(),
        // Optional picture from the film, 16:9. Without it the outline of the country stands in.
        still: image().optional(),
      })).default([]),
      // Optional places on the way, with the distance and the time since the start.
      stages: z.array(z.object({ place: z.string(), km: z.number(), time: z.string() })).default([]),
      draft: z.boolean().default(false),
    }),
});

const paintings = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/paintings' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      // The day it was finished, year first. The newest one stands on the easel; the page shows month and year.
      date: z.coerce.date(),
      image: image(),
      // What the painting shows, for people who can't see it.
      alt: z.string(),
      // Optional, e.g. "Acrylic on canvas".
      medium: z.string().optional(),
      // Optional width and height in centimetres, e.g. [40, 50].
      size: z.tuple([z.number().positive(), z.number().positive()]).optional(),
      draft: z.boolean().default(false),
    }),
});

export const collections = { reviews, projects, trips, paintings };
