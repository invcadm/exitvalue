# ExitValue — 70-second demo script

**Target:** 1920×1080, 30 fps, 70 seconds, captioned walkthrough, no voiceover.
**Status:** the video is intentionally not committed to git. Record/upload it separately and paste the public YouTube/Loom/X link into the submission form.

---

## Story

The video makes one argument:

> A treasury balance is a mark. The market pays for what it can absorb.
> ExitValue shows both numbers, then makes you defend the difference.

No claim is pre-baked. Every screen value comes from the committed CoinGecko snapshot used by the app.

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
| 1:04–1:10 | Close card | Repo URL, read-only, no custody |

## Caption track

```text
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

## Recording plan

1. `npm run build && npm run start -- -p 3002`
2. Open `http://127.0.0.1:3002` at 1920×1080, 100% zoom, bookmarks hidden.
3. Capture the landing page, dashboard top, waterfall, liquidity map, stress lab, validation and memo.
4. Add the three title/problem/close cards.
5. Use slow zoom/pan, 0.6 s crossfades, burned-in captions, H.264 `yuv420p`.
6. Upload to YouTube/Loom/X and verify the link works logged out.

## QA checklist

- [ ] 1080p, 30 fps, H.264, `yuv420p`
- [ ] 70 seconds, under the 3-minute submission limit
- [ ] Captions readable on light and dark scenes
- [ ] Values match the current committed snapshot
- [ ] No secrets, local paths, wallet keys, `.env` content or database rows on screen
- [ ] Read-only disclaimer on the closing card
- [ ] Public video link checked in a private browser window

## Backup plan

If the video cannot be uploaded, the live walkthrough works from the repo: open `/t/atlas-dao`, then visit `Liquidity map`, `Stress lab`, `Validation`, and `Risk memo`.
