# How the SHED team works

Everyone reads `CLAUDE.md` (the product and the rules) and `docs/PLAN.md` (what's next) before starting. The repo is the only source of truth: no copies of the plan in chats or project docs.

## Setting up

### 1. The coder: a Claude Code session in the cloud

No local machine needed. Start a Claude Code session on the web (claude.ai/code), pick the **atomiquest/shed** repo, and paste the kickoff prompt below. It reads this repo's `CLAUDE.md` and `.claude/agents/` on its own and can push to GitHub.

- It doesn't need the CoinGecko key: the data refresh runs on GitHub Actions, and the page works from the committed `data/snapshot.json`. Keep the key out of cloud sessions.
- Cloud sessions may not reach api.coingecko.com directly. That's fine for the same reason; ask OG SHED or run the workflow if fresh data is needed.
- Several cloud sessions can run at once for separate tasks, but only one edits `index.html` at a time.

Prefer your own machine? `git clone https://github.com/atomiquest/shed && cd shed && claude`, approve the `coingecko-docs` MCP, check `/agents` lists five agents, and keep any local key in `.env` only.

### 2. OG SHED: the original claude.ai chat in the SHED project

The coordinator and research designer. Already set up. Use it for research (gecko biology, species, references, the metaphor), reviews, browser checks in your Chrome, and to keep `docs/PLAN.md` current. Research notes go in `docs/research/`; decisions go in `docs/PLAN.md`.

### 3. Optional role chats in the SHED project

Only start one when you want to think something through with a specialist yourself; inside Claude Code the coder calls the agents on its own. The chat needs GitHub connected to read the repo. Open it with:

> You're the {designer | data-analyst | qa-tester | judge | storyteller} for SHED. Read CLAUDE.md, docs/PLAN.md and .claude/agents/{role}.md in github.com/atomiquest/shed, and follow the agent file.

Not needed for design research: OG SHED covers that.

### 4. The illustrator: a ChatGPT project

Makes still images: concept art, colour studies for the species decision, and promo images (demo thumbnail, X images, the submission cover). Never the gecko on the site, logos or figures. Setup, the instructions to paste and the first prompts: `docs/illustrator.md`. Keepers go in `docs/research/art/` with their prompts.

## Kickoff prompt for Claude Code (Phase 1)

> Read CLAUDE.md, docs/PLAN.md and docs/TEAM.md. We're starting Phase 1 (design). The gecko's species and colours are not decided yet, so don't change the palette. First, move every colour in index.html (CSS variables, canvas fills, the token card, the particle colour mix) into one palette object at the top of the script, with no visual change, so a new species is a one-line swap. Then use the designer agent to screenshot the page at 1440px and 390px, critique the gecko and the first screen, and redesign the gecko's anatomy so it reads unmistakably as a gecko: broad flat head, lidded eyes, toe pads, a thick tail base. Keep it original, never CoinGecko's mascot. Run the qa-tester before each commit, and tick what you finish in docs/PLAN.md.

## Ground rules for working together

- **Pull before you start, push when you finish.** Only one session edits `index.html` at a time; say so in your commit if you're mid-way through something.
- **Every task ends with a commit** and a tick in `docs/PLAN.md`. Decisions go in the decisions table with the reason.
- **Reviews.** The data-analyst reviews any change to the script, the rules or a figure. The qa-tester runs before visual changes ship. The judge reviews at the end of each phase.
- **atomiquest decides** product questions (look, wording that represents the project, anything public or account-related). Agents propose; they don't post, submit or deploy.
- **Keys and accounts** never pass through chats or files in the repo.
