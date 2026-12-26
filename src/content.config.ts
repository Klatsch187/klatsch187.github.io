/**
 * Content collections: plain Markdown files, checked against a schema at build
 * time so a typo fails with a clear message. `draft: true` hides an entry.
 */
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

const reviews = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/reviews' }),
  schema: z.object({
    title: z.string(),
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
      year: z.number().int(),
      photos: z.array(z.object({ src: image(), alt: z.string() })).default([]),
      draft: z.boolean().default(false),
    }),
});

export const collections = { reviews, projects, trips };
