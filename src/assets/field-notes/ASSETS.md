# Field Notes visual assets

## Current assets

- `hero.png`: generated 3D still life with a transparent background. Revised die: top 1, left 2, right 3. Built-in image-generation **edit** mode; the rest of the original artwork was preserved.
- `dice.png`: revised single charcoal die, with top 1, left 2, right 3. Built-in image-generation **edit** mode.
- `mountains.png`: original generated illustrative alpine landscape. Built-in image-generation mode.
- `racing-bike.jpg`: real photograph of a complete carbon road-racing bike by **Markus Spiske**, downloaded September 20, 2026. The earlier handlebar photograph (`cycling-photo.jpg`) and synthetic image (`cycling.png`) are superseded source assets and are not imported by the site.

The generated illustrations do not document personal trips or possessions. Astro generates responsive WebP variants at build time. The decorative images use empty alt text because their adjacent HTML provides their meaning.

## Cycling photograph: source and license

- Photographer: Markus Spiske.
- [Photo page: blue and white road bike leaning on wall](https://unsplash.com/photos/blue-and-white-road-bike-leaning-on-wall-vj4Qi9ToRXQ).
- Photo published June 16, 2021; Canon EOS 5D Mark IV with a Leica Elmarit-R lens; Gesees, Germany.
- [Unsplash License](https://unsplash.com/license), permitting download and use for commercial and non-commercial projects.
- Source asset: https://images.unsplash.com/photo-1623858898311-55c0c487f5f9?auto=format&fit=max&fm=jpg&q=85&w=1600
- The site serves a local copy, with responsive compression by Astro.

## Revision prompts — built-in image generation, September 20, 2026

### hero.png

Use case: precise-object-edit. Edit target: the supplied transparent hero still life. Correct ONLY the charcoal die at the lower right, keeping the ivory globe, bottle, map, leaves, lighting, framing and genuine alpha transparency unchanged. Replace the die with a physically correct ordinary six-sided charcoal cube with gently rounded corners and ivory inset pips. Exactly THREE visible faces: the TOP has exactly ONE centered pip; the LEFT facing face has exactly TWO pips on its diagonal; the RIGHT facing face has exactly THREE pips on its diagonal. No other pips, no four, no five, no duplicated values on adjacent faces. The pip positions must lie on each face plane and follow its perspective. Each pip equal in real size. Opposite faces sum to seven, as on a real die. Keep the die the same size and position, grounded on the folded map. Do not change any other object. No text or typography. Preserve the transparent background and soft contact shadows.

### dice.png

Use case: precise-object-edit. Edit target: supplied website dice photograph. Fix the impossible dice. Replace the two dice with ONE single real charcoal black rounded-edge cubic die on the same warm ivory paper, softly lit with the olive sprig and blank paper off to the side. The die sits flat on a full face with realistic contact shadow, not on an edge, not floating. Three visible faces only, seen from slightly above: TOP face exactly ONE centered ivory pip; LEFT-facing face exactly TWO diagonal ivory pips; RIGHT-facing face exactly THREE diagonal ivory pips. These three faces 1, 2 and 3 meet at one common corner. Pips must be correctly aligned with each face perspective, no pip wrapping across an edge. Standard die opposite faces sum to seven. Perfect simple pip counts and geometry are essential. A premium but believable tabletop photograph, natural understated charcoal material with light fine wear, no unreal large marble flecks. Keep landscape 4:3 framing, warm neutral ivory background and soft olive sprig. Die fills left-middle 60% of the frame with generous breathing room. No words, labels, icons, typography, logos, second die or other game pieces.

## Original mountains prompt

Create a high-quality editorial landscape photograph for a travel journal website tile. A winding narrow hiking trail through muted olive alpine meadow leads toward dramatic sharp pale gray limestone mountain peaks, a little snow in crevices, gentle cloud-filled sky, late summer. No people, no buildings, no lettering, no borders. An evocative place to wander, not a named exact location. Beautiful analog travel photography, fine natural grain, warm light, subdued colors and cream highlights that fit the attached Field Notes mockup. Landscape 4:3 composition, bold mountain shape reads well at a small size. Fill the frame with the landscape.
