# Visual contract

These are the signatures of the style: a dark, quiet, editorial page where large photographs move slower than the text, hairline display serif headlines sit low on the image, and every label is tiny tracked capitals. A new product may change copy, photos and the colors marked "changeable", but keeps every measurement below. `scripts/check-page.mjs` measures the page at 1440 px and 390 px.

## 1. Nav

- Fixed, 56 px tall at desktop / 52 px under 720 px. Three columns: wordmark left, 4 links centered, one text link right.
- Wordmark: display serif 17 px with 0.3 em tracking, uppercase, plus an 11 px tracked subtitle line under it.
- Links: 11 px, 600 weight, 0.2 em tracking, uppercase, 36 px apart. Hidden under 720 px.
- Transparent over the hero; after 80 px of scroll it turns solid (`--bg` at 92% with a 10 px blur and a 1 px line). No logo image, no button-shaped CTA, no hamburger drawer.

## 2. Hero

- Full screen: 100 svh, at least 640 px (620 px on phone). One photograph, full bleed, moving at parallax factor 0.18.
- Copy block bottom-left, 64 px from the bottom (88 px on phone): 11 px kicker, then a two-line headline, then at most 3 lines of 14 px body at max 380 px wide.
- Headline: display serif 68 px / 40 px on phone, tracking -0.055 em, line height 1.04, max 6 words per line, ends with a full stop.
- "Scroll to explore" cue bottom-right with a 48 px hairline. No buttons in the hero.
- A bottom-to-top scrim from `--bg` at 92% keeps the copy readable; never put a box behind the text.

## 3. Material

- 150 svh tall section (130 svh on phone) with a sticky 100 svh close-up photo (parallax 0.12).
- Copy right-aligned, vertically centered, max 600 px wide (bottom-left on phone): kicker, 56 px / 34 px headline in two lines, 14 px body max 400 px.

## 4. Manifesto

- 160 px top, 140 px bottom padding (96 px on phone). 960 px content width, 5fr / 7fr columns, 72 px gap (one column on phone).
- Left: roman-numeral kicker + 40 px / 30 px statement. Right: a 15 px lead paragraph, a 14 px muted paragraph, then exactly 3 stats.
- Stats: 30 px / 24 px display numbers with 11 px labels, separated from the text by a 1 px line and 28 px. Every number comes from the user's sentence or brief; if there are no numbers, use three short facts instead ("1 kiln").

## 5. Anatomy

- `--surface` band, 120 px padding (88 px on phone). Heading row 5fr / 7fr, then a 16:9 photograph (4:5 on phone) with parallax 0.08.
- 2-3 hotspots: 28 px circles with a 1 px border and a plus icon that turns 45 degrees when open. One note open at a time; Escape closes. Notes 240 px wide (full width at the bottom on phone), 13 px text, 11 px label.

## 6. Collection

- 3 cards in a row with 24 px gaps (one column, 40 px gaps on phone). Image 4:5; title display serif 22 px; 11 px meta row.
- Hover or focus: photo scales to 1.04 over 900 ms and a "View" link with an arrow slides in. Cards link to the enquiry section unless the user gives real URLs.

## 7. Enquire and footer

- Centered: kicker, 48 px / 34 px headline, one 14 px line, then a form 520 px wide: email field and button, both 52 px tall, square corners.
- The form validates in the page and shows a message under it (invalid: warm red border and text). It never sends data anywhere unless the user wires it to their own endpoint.
- Footer: one line, 11 px tracked capitals, brand left, note right.

## Type scale

| Role | Desktop | Phone | Font / weight |
| --- | --- | --- | --- |
| Hero headline | 68 px | 40 px | Display (Italiana) 400 |
| Section headline | 56 px / 48 px / 40 px | 34 px / 30 px | Display 400 |
| Card title / stat | 22 px / 30 px | 22 px / 24 px | Display 400 |
| Body | 15 px lead, 14 px secondary | same | Text (Manrope) 400 |
| Kicker, nav, labels | 11 px, 0.2-0.28 em tracking | 11 px | Text 600, uppercase |
| Minimum on the page | 11 px | 11 px | - |

## Color tokens

| Token | dusk (default) | linen | moss | Changeable |
| --- | --- | --- | --- | --- |
| `--bg` | #0B0D0F | #EEEAE3 | #0D120F | theme |
| `--surface` | #111417 | #E5E0D7 | #131A15 | theme |
| `--ink` | #ECE6DC | #1C1B18 | #E4E7DC | theme |
| `--muted` | #9D978D | #6A645A | #98A091 | theme |
| `--accent` | #C9B79C | #8A6F4E | #AEB98E | yes (brand color, used only for focus rings, note labels and the image-less plate) |
| `--photo-tone` | brightness .78 | brightness .98 | brightness .76 | theme |

Photographs are graded darker on dark themes so white headlines stay readable. Never use a saturated brand color for large areas.

## Motion tokens

| Token | Duration | Easing | Used for |
| --- | --- | --- | --- |
| `--dur-fast` | 200 ms | cubic-bezier(.2,.7,.1,1) | hover, hotspots, notes |
| `--dur-nav` | 400 ms | same | nav turning solid |
| `--dur-reveal` | 800 ms, staggered 120 ms | same | text rising 24 px into place |
| `--dur-zoom` | 900 ms | same | card photo zoom to 1.04 |
| parallax | factors 0.18 / 0.12 / 0.08 | per animation frame | hero, material, anatomy photos |

Under `prefers-reduced-motion: reduce`, parallax stops, reveals are already visible and every transition is instant.

## Photos

- Three photographs per page: a wide establishing shot (hero), an extreme close-up of the material (material section) and a process or place shot (anatomy). Collection cards reuse crops of them unless the user has product shots.
- Look: dim natural light, deep shadows, muted earth tones, shallow depth of field, no people facing the camera, no text or logos. `references/image-prompts.md` has the prompt recipe.
- Size: 1600 px wide JPEG, under 300 KB each. Without photos, use `<div class="plate" data-parallax="0.18"></div>` in place of the `<img>`.
