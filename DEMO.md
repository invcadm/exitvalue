# ExitValue — 70-second demo video

**File:** [GitHub release MP4](https://github.com/invcadm/exitvalue/releases/download/v1.0.0/exitvalue-demo.mp4) · [repo copy](docs/video/exitvalue-demo.mp4)
**Poster:** [`docs/video/poster.png`](docs/video/poster.png)
**Format:** 1920×1080 · 30 fps · H.264 · 70.6 s · no voiceover
**Style:** captioned product walkthrough, motion from zoom/pan over 1080p captures

---

## Story

The video makes one argument:

> A treasury balance is a mark. The market pays for what it can absorb.
> ExitValue shows both numbers, then makes you defend the difference.

No claim in the video is pre-baked. The screen values come from the committed CoinGecko snapshot used by the app.

## Shot list

| Time | Visual | Caption |
| --- | --- | --- |
| 0:00–0:05 | 3D hero: vault → liquidity funnel | — |
| 0:05–0:11 | Problem card | — |
| 0:11–0:17 | Landing page | One snapshot. Every number recomputed. |
| 0:17–0:26 | Atlas dashboard | Atlas DAO: $12.40M marked. $1.07M realizable today. / 91.4% does not fit through the pools in one day. |
| 0:26–0:34 | Waterfall + concentration | The haircut is capacity first: not exitable. / Then price impact, pool fees, priority, and time. |
| 0:34–0:42 | Liquidity map | Water-filled across pools under a 5% participation cap. |
| 0:42–0:49 | Stress lab | Explicit shocks, not probabilities. What breaks the runway? |
| 0:49–0:56 | Validation | Jupiter, Solana RPC, price triangles. 0 failures, 1 honest warning. |
| 0:56–1:04 | Signed memo | Sign the exact memo. ed25519 verified. An audit receipt, not a trade. |
| 1:04–1:10 | Close card | — |

## Full caption track

```
One snapshot. Every number recomputed.
Atlas DAO: $12.40M marked. $1.07M realizable today.
91.4% does not fit through the pools in one day.
The haircut is capacity first: not exitable.
Then price impact, pool fees, priority, and time.
Water-filled across pools under a 5% participation cap.
Explicit shocks, not probabilities. What breaks the runway?
Jupiter, Solana RPC, price triangles. 0 failures, 1 honest warning.
Sign the exact memo. ed25519 verified. An audit receipt, not a trade.
```

The captions are burned in. The video is intentionally silent; the cards and subtitles carry the argument without a synthetic voiceover.

## Source assets

| Asset | Path |
| --- | --- |
| Final cut | `docs/video/exitvalue-demo.mp4` |
| Poster / thumbnail | `docs/video/poster.png` |
| Caption track | `docs/video/captions.ass` |
| Title / problem / close cards | `docs/video/cards/*.html` |
| Bottom gradient overlay | `docs/video/assets/bottom-gradient.png` |
| 1080p captures | `docs/video/frames/` (generated from the running app) |

The frames are viewport captures from the production build at 1920×1080. The app must be running on `http://127.0.0.1:3002` and rendered with the committed snapshot.

## Regenerate

1. `npm run build && npm run start -- -p 3002`
2. Capture the 1080p frames listed in the shot list (landing, dashboard top, waterfall, liquidity, stress, validation, memo).
3. Render the three cards at 1920×1080 from `docs/video/cards/*.html`.
4. Assemble with FFmpeg: 30 fps, `libx264`, `yuv420p`, 0.6 s crossfades, then burn `captions.ass` and the bottom gradient.
5. Verify with `ffprobe` that the result is 1920×1080, ~70.6 s, H.264, and that the poster and video links resolve from `README.md` and `SUBMISSION.md`.

## QA checklist

- [x] 1080p, 30 fps, H.264, `yuv420p`
- [x] 70.6 s, under the 3-minute submission limit
- [x] Captions readable on light and dark scenes
- [x] Poster is a separate 1920×1080 image
- [x] No secrets, local paths, wallet keys, or `.env` content in any frame
- [x] Values match the current committed snapshot
- [x] Read-only disclaimer on the closing card
- [x] Video file size under 20 MB

## Backup plan

If the video cannot be uploaded or played, the same walkthrough exists in the app: open `/t/atlas-dao`, then visit `Liquidity map`, `Stress lab`, `Validation`, and `Risk memo`. The public repo also contains the poster and all screen captures, so reviewers can reproduce the video without a key.
