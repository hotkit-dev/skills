# Inspiration and credit

## The original

- **Creator:** @twoclipping on X
- **Post:** https://x.com/twoclipping/status/2103273003555402193 (published 2026-09-24)
- **Format:** 14 seconds, square, one continuous shot

The creator built the reel entirely in code, open-sourced the prompt template behind it in the post, and invited people to recreate the design.

## What this Skill keeps from the idea

- One shape, never cut: the same element changes size, radius and color while its content swaps with a short blur.
- A cursor drives every change with clicks and drags; the camera zooms so each state fills the frame.
- Springs computed in closed form from time, with at most a small overshoot.
- The same chain of twelve states on a 120 BPM grid, ending on the first frame so it loops.

## What is new here

- Layout, words and icons are redrawn. The default paper theme keeps the original's calm mood (warm off-white canvas, black shapes, a warm gradient cover) with our own colour values; frost, night and sand are alternatives, plus a brand-accent override. Type is Geist (free, SIL OFL) with Space Mono for times.
- Every label is an editable slot with a measured character limit and an automatic fit check.
- Our own motion values: per-property springs, a two-edge indicator that travels from toggle knob to tab bar to the chart header, a hover tooltip that rides the line, and a palette row that turns into the toast.
- Two render routes: the bundled Chrome and FFmpeg renderer, and HyperFrames.

No frames, audio or code from the original video are included.
