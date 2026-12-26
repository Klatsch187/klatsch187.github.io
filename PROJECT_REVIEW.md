# Project review — 20 September 2026

> Written for the earlier "Field Notes" design. The site was rebuilt around Swiss
> trail signs in December 2026: components, charts and styles named below have
> changed. The open point that still stands is content only you can write:
> reviews and trip stories. See the README for the current structure.

The site already has a useful structure: a personal homepage, isolated games,
and Markdown reviews. The largest remaining improvement is to replace the
sample content with things that are actually yours. Keep the existing visual
direction and static hosting while doing that.

## Fixed in this maintenance pass

| Area | Problem | Result |
| --- | --- | --- |
| Reviews | CSS overrode `hidden`, so filters changed the count but left cards and the empty message visible. | Filtered content is actually hidden; dates render in UTC and star ratings enforce half-point increments. |
| Games | Blocked storage reads crashed both games; cleanup left a restart listener attached; browser Back could restore unresponsive controls. | Scores fall back to memory, listeners/timers are cleaned up, and cached game pages remount on return. |
| Reaction test | Holding a key could trigger repeated attempts; the green signal faded in after its timer started. | Repeated keydown events are ignored and the signal changes instantly. |
| Map/theme | Scoped styles missed generated tooltips and the root theme selector. | Tooltips and theme icons render correctly. Country notes use text rather than HTML, and embedded JSON escapes `<`. |
| Small screens | The navigation and fixed-width cards could exceed narrow screens; browser-default figure margins squeezed charts. | Navigation wraps, card minimums fit the viewport, headings scale, and figures use explicit spacing. |
| Training import | Duplicate exports inflated totals; invalid dates/durations could contaminate output; old-only imports could overwrite useful data with zeroes. | Sessions are validated/deduplicated, empty imports preserve existing data, and file replacement happens after writing succeeds. |
| Training model | Missing distances distorted speed; rounded minute labels could read `11:60`; edited config was ignored until re-import. | Pace uses only usable measurements, time rounding carries correctly, and the live config drives the panel. |
| Training display | Missing chart legends, stale data without dates, hard-coded sub-12 copy, and an elapsed countdown claiming “Raced at”. | Legends, data dates, configurable goal labels, and neutral scheduled-race wording. |
| Accessibility | Charts lacked usable data alternatives. | Expandable country/trait lists and a weekly training table. |
| Maintenance | No regression suite or pull-request build gate; dependency audit reported nine affected packages. | Node regression tests, PR/deployment checks, Node version declaration, and Astro 7 with patched dependencies. |

The Astro migration follows the official [v6](https://docs.astro.build/en/guides/upgrade-to/v6/)
and [v7](https://docs.astro.build/en/guides/upgrade-to/v7/) guides. HTML whitespace
behavior is kept compatible with the old templates. Map and theme selectors
follow [Astro's scoped/global styling rules](https://docs.astro.build/en/guides/styling/).
Game restoration uses the browser's [pageshow event](https://developer.mozilla.org/en-US/docs/Web/API/Window/pageshow_event).

## Direct improvements to do next

Effort estimates are approximate focused working time, excluding gathering your
photos, writing your stories, and exporting workouts.

| Priority | Improvement | Concrete first step | Effort |
| --- | --- | --- | --- |
| 1 | Finish the personal content | Replace `profile.json`'s bracketed intro. Review all timeline events, including the sample Japan trip, against your actual history. | 1–2 hours |
| 1 | Publish real reviews | Rewrite two or three of the six sample reviews, add your photos, and mark remaining samples `draft: true`. The current six all contain `PLACEHOLDER`. | 2–4 hours |
| 1 | Bring the training panel up to date | Confirm the race/date in `ironman-config.json`; the configured 6 September date has passed. Export recent workouts. The committed snapshot contains only three sessions and was generated on 11 July. | 30–60 minutes |
| 2 | Give the homepage a clear next action | Add a short “Currently building” or “Latest” block linking to one game, one real review, and your current sporting goal. | 1–2 hours |
| 2 | Make shared links useful | Add a real social-preview image and page-specific descriptions; review cards currently cannot be linked individually. | 1–2 hours for metadata |
| 2 | Finish type checking | Add `astro check` with typed component props, chart data, and DOM element types, then run it in CI. A production build alone does not type-check every script. | Half a day |
| 3 | Load charts when needed | Defer the map and Chart.js modules until their sections approach the viewport, retaining the text alternatives. Measure before/after transfer and interaction time. | Half a day |
| 3 | Automate browser regressions | Add tests for review filtering, blocked storage, mobile overflow, game restart, and repeated Back/Forward navigation. | Half a day |

## Things worth building on this foundation

| Idea | Small useful first version | Extend later |
| --- | --- | --- |
| Training journal | Weekly notes next to existing charts, with a goal and a short reflection. | Planned versus completed volume, race results, and a history of goals. |
| Travel journal | Give each visited country a page with dates, photos, and a short story; link it from the map and accessible list. | Trip routes, expenses you choose to share, related reviews. |
| Personal projects page | Three project cards with the problem, screenshots, source link, and what you learned. | Progress logs and completed-project writeups. |
| Better reviews | Individual `/reviews/[id]/` pages, shareable filter URLs, and related reviews. | Reading lists, category pages, and RSS. |
| A distinctive third game | A geography quiz built from your visited-country data. | Daily seeded challenges and local score history before adding accounts or public leaderboards. |

Suggested order: finish the intro and a few real reviews, refresh training,
then build one small training or travel journal feature. This gives the existing
pages substance and a reason for visitors to return.

## Validation and scope

- Run `npm test` for the regression suite and `npm run build` for all six static routes.
- Dependency check: `npm audit` reported zero vulnerabilities after updating.
- Browser checks cover production review filtering/search/sort, themes, map
  details, game interactions/navigation, and narrow-screen layout.
- The raw COROS exports, committed workout data, and personal copy were not
  rewritten. No production deployment or Git push was performed.
- The pace projection remains a simple training-speed heuristic. It does not
  estimate course conditions, fueling, or endurance from a few sessions.
