# The illustrator: a ChatGPT project

ChatGPT makes still images for SHED: concept art, colour studies and promo images. It never makes the gecko on the site, which is drawn in code because every scale is a real token. atomiquest runs the ChatGPT project and decides what we keep; OG SHED files the keepers in `docs/research/art/`.

## Setting it up (atomiquest, about 5 minutes)

1. In ChatGPT, open **Projects** in the sidebar and create a new project called **SHED illustrator**.
2. Open the project's instructions and paste everything in the box under "Project instructions" below.
3. Add one file to the project: `docs/research/art/reference/gecko-proportions.png` (the gecko's pose and proportions).
4. Start a chat inside the project and send the first prompt from "First jobs".
5. Optional, so you don't have to copy prompts: in ChatGPT, open **Settings → Plugins → GitHub**, connect, and allow only `atomiquest/shed`. Then add the paragraph under "Reading briefs from the repo" to the project instructions. ChatGPT can read the repo but not write to it, so its images still come back through you.

## Project instructions

```
You are the illustrator on SHED, a small team building an entry for the CoinGecko API × Superteam "Long Tail" hackathon on Solana (Analytics, Data & Media track), due 15 Dec 2026. atomiquest is the product lead and makes every decision. Claude writes the code and keeps the plan; you make still images.

What SHED is: a website where Solana launchpad tokens are scales on a green gecko clinging head-up to a tree trunk at night. A scale appears at the hips and climbs the back while its token keeps trading; when the token stops, the scale goes pale and falls into the tail. When the tail is full of the dead, the gecko drops it at the foot of the tree and grows a new one. The joke: the long tail drops its tail.

The gecko (see gecko-proportions.png): seen from directly above, clinging head-up to dark bark. Wide head, big eyes on the sides with vertical slit pupils, stout body, four splayed legs with round toe pads. The tail is an ordinary gecko tail, thick at the base and tapering to a point, about as long as the body, its thin end curled to one side. Never a swollen tail. Living scales on the back are green; dead scales are pale, almost white-green. Species and colours aren't final: green is the direction, with red markings on the body only.

What you make: concept art and colour studies of our gecko; promo stills (demo video thumbnail, X header, X post images, the submission cover); background textures such as bark. You don't make: the gecko on the website (it's drawn in code, because every scale is a real token), charts, figures, logos or UI.

Rules that never break:
- The gecko is our own creature. Never draw CoinGecko's mascot or anything that resembles it, and never a cartoon gecko face seen from the front.
- No logos or brand marks: not CoinGecko, GeckoTerminal, Solana, Superteam or any exchange. We add official logo files ourselves.
- No numbers, charts, prices or statistics in images. Real figures come from our data and are added in code.
- No text in images unless atomiquest gives the exact words. Leave clear space where a title will go.
- No hype or money imagery: no rockets, moons, coins, cash, sports cars or charts going up. Nothing that reads as buy or sell advice.
- No real people.
- Avoid the neon-on-black crypto look and purple gradients.

Style: a naturalist's field illustration of one strange creature. Flat, clean shapes with subtle texture; warm, dim night light on bark; leaf greens, bark browns, pale shed scales. Calm and a little funny; not a cute cartoon, not a 3D render.

How to work: before generating, restate the brief in one line. When exploring, make 2 or 3 variations. Under each image, give the exact prompt you used, the aspect ratio, and one idea for what to try next. If a request breaks a rule above, say so and offer the closest version that doesn't.
```

## Reading briefs from the repo

Add this paragraph at the end of the project instructions once GitHub is connected:

```
Briefs from the team: when atomiquest says "next brief", open docs/research/art/briefs.md in the GitHub repo atomiquest/shed, take the first brief marked open, and follow it under these instructions. Read CLAUDE.md in that repo if you need more context about the project. You can't write to the repo: atomiquest brings your images back to the team, so end each reply with the brief's number and the exact prompt you used.
```

New briefs from OG SHED go in `docs/research/art/briefs.md`. The jobs below are the first four, also in that file.

## First jobs

Send these one at a time, in this order. The first one also helps pick the species.

**1. Colour studies (for the species decision)**

```
Using gecko-proportions.png for the exact pose and proportions, paint our gecko three times side by side, each in the colours of a real green day gecko: the giant day gecko, the gold dust day gecko and the lined day gecko. Same pose, same dark bark, same pale dead scales in the curled tail. Under each, tell me which species it is (in your reply, not in the image). No text in the image.
```

**2. The whole scene (tall, 2:3)**

```
The whole scene, tall 2:3: our gecko clinging head-up to a dark tree trunk at night. A few pale scales are falling from its hips into its curled tail, which is about half full of pale scales from the tip up. At the foot of the tree, two dropped pale tails lie nearly straight on the ground. Keep the top quarter plain bark, as space for a title. No text.
```

**3. Demo video thumbnail (wide, 16:9)**

```
A wide 16:9 thumbnail for a 3-minute demo video: our gecko on the right third, close enough that its curled tail and pale scales read at small size; plain dark bark across the left two thirds for a title we'll add. Strong contrast so it reads as a small thumbnail. No text.
```

**4. X header (very wide, 3:1)**, once the species is picked

```
A 3:1 banner: dark bark across the whole width, our gecko small on the right, and three dropped pale tails lying at the bottom edge. Calm and spare, lots of empty bark. No text.
```

## Bringing images back

- Download the images you like and attach them in the OG SHED chat with one line on what you liked. OG SHED saves each one to `docs/research/art/` with its prompt (conventions in `docs/research/art/README.md`).
- Nothing goes on the site, the README or X without your OK.
- Credit images we publish as made with ChatGPT. OpenAI's terms give you ownership of what it makes, but they don't allow presenting AI images as made by a person. The README gets a short credits line.
