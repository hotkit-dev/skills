# Image prompts

Use these when the user has no photos and has an image tool of their own (any text-to-image model or chat app that makes images). Write prompts in English, ask for a wide 16:9 image, and generate each image once. Never put the user's brand name, a real brand or a real person in a prompt.

Fill the brackets from the one-line description: `[product]` is what they make, `[material]` is what it is made of, `[place]` is where it is made or used.

## Hero (wide establishing shot)

> Wide 16:9 cinematic interior photograph, very dark and moody: [product] resting on [surface] in [place], soft side light from a tall window, deep shadows, muted [palette] tones, shallow depth of field, subtle film grain, editorial catalogue look, no people, no text, no logos.

## Material (extreme close-up)

> Wide 16:9 extreme macro photograph of [material detail of the product], low raking warm light, background falling to black, tactile texture, shallow depth of field, subtle film grain, no text, no logos.

## Process or place

> Wide 16:9 photograph of [where or how it is made], dim light with one shaft of window light, dark shadows, muted palette, documentary editorial style, subtle film grain, no faces, no text, no logos.

## Light theme (linen)

Swap "very dark and moody" for "soft overcast daylight, calm airy atmosphere, pale [palette] tones, gentle shadows".

## After generating

1. Look at each image at full size: no letters, logos or extra fingers; the subject sits where the copy will not cover it (hero copy is bottom-left, material copy is right).
2. Resize to 1600 px wide JPEG under 300 KB and save as `assets/hero.jpg`, `assets/detail.jpg`, `assets/process.jpg`.
3. Move hotspots in the anatomy section onto real features of `process.jpg`.
