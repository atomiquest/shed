# The page, reworked: mockup (design edit 21)

OG SHED's mockup of the reworked page, approved by atomiquest on 5 Dec 09:47 ("mockup looks good! go"). The spec is design edit 21 in `docs/PLAN.md`; this folder is the picture of it.

- `proposed-desktop.jpg`: the whole page at 1,440 wide. `proposed-desktop-first-screen.png`: the first 900 px.
- `proposed-desktop-october.jpg`: the same with Survival's second tab ("October, a month later") open.
- `proposed-phone.jpg`: the whole page at 390 wide.
- `mockup/`: the HTML the stills were drawn from (open `proposed-desktop.html` or `proposed-phone.html` in a browser), with its fonts and images. `gen.py` is the script that wrote it, kept as a record.

What the mockup is and isn't:

- **Its figures are the snapshot of 4 Dec 23:21 UTC**, lifted by `gen.py` from the text the live page itself computed (rendered from `data/snapshot.json`), never typed. The build computes every figure from the data as the page does today.
- **The gecko is a still** of the page on 4 Dec, before the bigger gecko (edit 15a) and the trees (edit 15). The build keeps today's live scene.
- **Controls are drawn, not wired**, except Survival's two tabs in the canvas version. The build keeps every behaviour the page has: playback, period picker, row click lighting the scales, wallet check, cards, sharing.
- About 650 words on first look at 1,440 with How we count's folds closed, against about 1,190 on the live page of 4 Dec.
