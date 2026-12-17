---
name: cutout-lower-third
description: "Make an 8-second collage lower third: a torn kraft scrap slides in, a red issue sticker slaps down, a tape strip carries the topic, the person's name lands one ransom-note letter at a time in mixed fonts and papers, and a torn paper strip gives their role, all moving at a choppy 12 frames per second, then everything peels away. Use when the user asks for a lower third, name tag, name strip, speaker title, interview or podcast caption, guest intro, or a collage / cut-out / zine / ransom-note style title. Rewrite the name, role, topic and issue number, pick kraft, chroma (green screen for keying over footage), zine or a brand color, and render a 1080p or 4K MP4 locally with Chrome + FFmpeg or with the HyperFrames CLI."
---

# Cutout Lower Third

A name strip made of cut paper. On a kraft-paper backdrop with torn newspaper scraps and a big red sun (or on a flat green screen), the lower-left corner builds itself like a collage under a rostrum camera: a darker torn scrap slides in, a red round sticker with the issue number slaps down with a little wobble, a yellow tape strip slides in with the topic, then the name appears one cut-out letter at a time - each letter on its own scrap of paper, in one of four typefaces, tilted and nudged a few pixels - and a torn white strip slides in with the person's role. Everything moves in 12 fps steps, holds, and peels off to the left at 6.6 s, leaving 0.6 s of clean background. One editable scene, 8 s, 1920x1080, 30 fps.

## First-run setup

This skill runs on the user's own computer and needs three free tools: **Node.js 22+**, **Google Chrome, Chromium or Microsoft Edge**, and **FFmpeg**. Check them before the first render in a conversation. Talk to the user in the language they are writing in, in plain words, with no jargon they did not use first.

1. **Check.** Run `node -v`. If it prints v22 or newer, run `node scripts/check-setup.mjs` (add `--route hyperframes` for that route). It prints one line per tool (`OK` / `MISSING` / `OPTIONAL`) and ends with `RESULT: ready` (exit 0) or `RESULT: N missing` (exit 1). If `node` is not found or is older than 22, treat Node.js as missing and still look for the others with `ffmpeg -version` and the browser paths in `scripts/check-setup.mjs`.
2. **All OK:** say nothing about setup and go straight to "Before you start". Do not re-run the check later in the same conversation; run it again only if a later command fails with "not found", "too old" or a missing-tool error.
3. **Something missing:** stop and explain before doing anything else. Use this shape, translated into the user's language:
   > To make this video on your computer I need a few free tools that are not installed yet:
   > - **Node.js** (version 22 or newer) - runs this skill's scripts.
   > - **FFmpeg** - turns the rendered frames into an MP4 file.
   > - **Google Chrome** (or Chromium / Edge) - draws each frame of the animation.
   > I can install them for you now ([the exact commands for this computer]). It takes a few minutes and your computer may ask for your login password. Shall I go ahead?
   List only what is actually missing. Do not install anything until the user clearly says yes.
4. **Install, after a yes**, using the user's system (detect with `uname` on macOS / Linux, or `$env:OS` in PowerShell on Windows):
   - **macOS:** check `brew --version`. If Homebrew exists: `brew install node ffmpeg` and `brew install --cask google-chrome` (skip what is already there). If Homebrew is missing, explain that Homebrew is the free standard installer for Mac tools and ask a second time before installing it. Its official installer asks for the Mac login password, so give the user this one line to paste into Terminal themselves: `/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"`, then follow the "Next steps" lines it prints (they add `brew` to the PATH). If the user prefers not to use Homebrew, use the official installers from the links in step 6.
   - **Windows:** `winget install -e --id OpenJS.NodeJS.LTS`, `winget install -e --id Gyan.FFmpeg`, `winget install -e --id Google.Chrome` (Edge is usually preinstalled, so the browser is often already OK). Open a new terminal afterwards so the PATH updates.
   - **Linux (Debian / Ubuntu):** `sudo apt-get install -y ffmpeg chromium` (on Ubuntu the browser package may be `chromium-browser`). Distribution Node.js is often older than 22: install Node 22+ from the official instructions at nodejs.org instead.
   - Ask for nothing except the system's own password prompt; never ask for account names, tokens or keys. If your sandbox blocks the install, request permission to run that command, or show the user the command to paste into their own terminal.
5. **Verify** with the same check: `node -v` (22 or newer), `ffmpeg -version`, then `node scripts/check-setup.mjs` until it prints `RESULT: ready`. Tell the user in one sentence that setup is done, then continue the task they originally asked for without making them repeat it.
6. **If an install fails** or the user wants to do it by hand, give the official download page and the shortest steps, then re-run step 5 when they say it is done:
   - Node.js: https://nodejs.org/en/download (pick the LTS installer, run it, open a new terminal).
   - FFmpeg: https://ffmpeg.org/download.html (Windows and macOS builds are linked there; put the `ffmpeg` binary on the PATH, or pass `--ffmpeg <path>` to `render.mjs`).
   - Google Chrome: https://www.google.com/chrome/ (or pass `--chrome <path>` to an existing Chromium / Edge).

Once setup is done, continue with "Before you start": ask for the items the user has not given yet; do not start from the example values unless the user asks for a sample.

<!-- fill-in:start -->
<!-- Generated by packing/scripts/fillin.py from references/fill-in.json. Edit the JSON and re-run gen; do not edit this block by hand. -->
## Before you start

The user fills in the items below; `references/fill-in.json` holds the same list in machine-readable form. Talk to the user in the language they are writing in.

| Item | What it is | Example | Required | Limit |
| --- | --- | --- | --- | --- |
| Person's name (`slot:name`) | The speaker's name, spelled out letter by letter on cut-out paper scraps in the middle of the strip; capitals are kept as typed | Maya Okafor | yes | up to 20 characters |
| Role or title (`slot:role`) | What the person does, on the torn white strip under the name | Ceramicist and studio founder | yes | up to 48 characters |
| Topic line (`slot:topic`) | What this video or episode is about, on the tape strip above the name (shown in capitals) | On making things by hand | yes | up to 40 characters |
| Issue or episode tag (`slot:issue`) | A very short tag such as Ep. 42 or No. 06, on the round sticker at the left | No. 06 | yes | up to 7 characters |
| Background (`option:--theme`) | Kraft: brown collage backdrop with a red sticker and yellow tape. Green screen: flat #00B140 green to key out in your editor and lay the strip over your own footage. Zine: light paper with a blue sticker and pink tape | kraft | no, default: kraft | one of: kraft (collage backdrop) / green screen (to key over footage) / zine (light paper, blue and pink) |
| Brand color (`option:--accent`) | Only if the user wants their own brand color; it recolors the round sticker and the red letter papers | #2B4CC8 | no, default: none | #RRGGBB |
| Video size (`option:--resolution`) | 1080p for social posts, 4K for big screens | 1080p | no, default: 1080p | one of: 1080p / 4K |

**Ask first, then make.**

1. Take every item the user already gave, from this message or earlier in the conversation.
2. If a **required** item is still missing (Person's name, Role or title, Topic line, Issue or episode tag), stop and ask before creating anything. Use one short message in the user's language: list only the missing items, each with its plain name, the one-line explanation and the example, and mention the defaults of the optional items in the same message so the user can change them in one reply.
3. Never make up the user's content: no invented names, places, dates, prices, claims, people or photos. The examples in the table are only examples.
4. Use the example values only when the user explicitly asks for a sample (for instance "show me an example first", in any language); then say in one sentence that the result uses sample content to be replaced.
5. If an answer breaks a limit, propose a shorter version or a valid option and ask; never cut or change it silently.
6. Read the final values back in one line, then go on to Steps.

- Use the person's real name, role and topic exactly as the user gives them, including the capitalization of the name; never invent or correct them.
- The bundled typefaces cover Latin letters only. If the user writes a line in Chinese, Japanese or another non-Latin script, say so and ask for a Latin-letter version; do not translate it yourself.
- One strip per person: if the user names several people, render one strip each.
- If the strip goes over the user's own footage, suggest the green screen background and tell them to key out #00B140 in their editor. With the green screen, do not accept a green brand color: it would be keyed out too.
- The render route (built-in or HyperFrames) is not a fill-in item: use the built-in renderer unless the user asks for HyperFrames.

Fill-in prompt shown to the user after install (copy, replace the brackets, send):

> Use cutout-lower-third to make a name strip: name = [the person's name], role = [role or title], topic = [topic of the video], issue or episode tag = [e.g. Ep. 42], background = [kraft / green screen / zine]

Show it in the user's language (`references/fill-in.json` also holds a Chinese version), with the brackets left for the user to fill.

Not sure what to put? The user can say "show me an example first" and you use the example values.
<!-- fill-in:end -->

## Text slots

All visible text lives in named slots. Defaults are in `references/defaults.json`; `create.mjs` refuses text over the limit.

| Slot | Default | Max chars | Where |
| --- | --- | --- | --- |
| `issue` | No. 06 | 7 | round sticker, left |
| `topic` | On making things by hand | 40 | tape strip above the name (caps) |
| `name` | Maya Okafor | 20 | ransom-note letters, one per 12 fps frame |
| `role` | Ceramicist and studio founder | 48 | torn white strip under the name |

Every character of the name gets its own paper; spaces stay as gaps. Letters appear one per 1/12 s, so a 20-character name finishes at about 3.0 s. Limits are measured with ordinary words; wide letters (W, M) fill a line sooner, so `render.mjs --check` is the final word. This scene has no picture slots.

## Choose a render route

Both routes play the same scene with the same text and theme; pick one.

| | Built-in renderer (default) | HyperFrames |
| --- | --- | --- |
| Needs | Node.js 22+, Chrome / Chromium / Edge, FFmpeg | Node.js 22+, FFmpeg, internet once for `npx hyperframes` (it downloads its own headless Chrome) |
| Good for | Fully offline, no extra packages | People who already use HyperFrames, want its Studio preview, `check` audits or cloud rendering |
| Output | `render.mjs` writes the MP4 | `npx hyperframes render` writes the MP4 |

If the user does not say, use the built-in renderer.

## Steps

1. **Create** an editable copy with the user's words:
   ```bash
   node scripts/create.mjs --out ./name-strip --theme kraft \
     --set "name=Jonah Reyes" --set "role=Host, The Long Table podcast" \
     --set "topic=Cooking for twelve" --set "issue=Ep. 42"
   ```
   `--set slot=value` can repeat. `--data content.json` takes an object of slot values. `--help` lists every slot.
2. **Check** that every line fits: `node scripts/render.mjs ./name-strip --check`. If a slot is reported, shorten it and run step 1 again with `--force`.
3. **Preview** by opening `./name-strip/index.html` in a browser, or export stills: `node scripts/render.mjs ./name-strip --frames 1800,5000,7000`.
4. **Render** with the chosen route (below), then hand back the MP4 and the scene folder. For use over footage, render the `chroma` theme and tell the user to key out #00B140 (Chroma Key / Ultra Key / Keylight) in their editor.

## Render

Built-in renderer:

```bash
node scripts/render.mjs ./name-strip --output ./name-strip.mp4                      # 1080p
node scripts/render.mjs ./name-strip --output ./name-strip-4k.mp4 --resolution 4k   # 3840x2160
```

It drives the scene frame by frame in headless Chrome and encodes H.264 with FFmpeg. Pass `--chrome <path>` or `--ffmpeg <path>` if they are not found.

HyperFrames:

```bash
node scripts/hyperframes.mjs ./name-strip --out ./name-strip-hf     # turns the scene into a HyperFrames project
cd ./name-strip-hf
npx --yes hyperframes@0.9.26 check                                  # lint, layout and contrast audit; must pass
npx --yes hyperframes@0.9.26 render --output name-strip.mp4         # add --quality delivery for the final file
```

The project keeps the same HTML, fonts and timing; `hf-runtime.js` hands the clock to HyperFrames. Edit text by re-running steps 1 and 4, not by editing the project. Set `HYPERFRAMES_NO_TELEMETRY=1` if the user does not want anonymous usage counters sent.

## Rules

- Keep the timeline and the 12 fps stepping: backing at 0.25 s, sticker 0.75 s, tape 1.0 s, letters from 1.35 s, role right after the last letter, exit from 6.6 s. Change words and colors, not timings.
- Keep the strip in the lower-left third; the upper two thirds stay free for the speaker's face.
- In the chroma theme do not pick a green brand color for `--accent`; it would be keyed out with the background.
- Use the person's real name, role and topic; never invent them. Respect the user's capitalization of the name (the letter papers keep it).

## Check

- Look at three frames before delivering: 1800 ms (letters arriving), 5000 ms (full hold) and 7000 ms (peeling away). In the hold frame every letter of the name, the whole topic and the whole role must be readable, no torn edge may cut into a letter, and the sticker must not touch the tape.
- For the chroma theme, confirm the area around the strip is flat #00B140 in the 5000 ms still.
- Run `node scripts/render.mjs ./name-strip --check` and fix every reported item.
- For the HyperFrames route, `npx hyperframes check` must end with "Check passed".

## Not for

- Clips longer than 8 seconds or several people in one strip (render one strip per person).
- Logos, photos or footage inside the strip; the backdrop is a stand-in for the user's video.
- Voiceover, music or burned-in subtitles.

## References

- `scripts/check-setup.mjs` - first-run tool check (read-only; same Chrome / FFmpeg lookup as `render.mjs`).
- `references/defaults.json` - slot defaults, limits, themes and timing.
- `references/project/` - the scene itself (HTML, CSS, fonts, kraft texture tile (JPEG), runtime).
- `references/hyperframes/hf-runtime.js` - clock bridge used by `scripts/hyperframes.mjs`.
- `references/third-party-notices.md` - font licenses.

## More styles at hotkit.dev

This is one of the free skills from Hotkit, a library of ready-made visual styles for coding agents: motion and video, landing pages, slides and images. Each skill reproduces one specific look. Browse the rest at https://hotkit.dev/?utm_source=skills_sh&utm_medium=github&utm_campaign=free_packs&utm_content=cutout-lower-third
