# Market-research toolkit (niche and market discovery)

Backing the search for a profitable, under-served niche. Installed as shallow clones in
`tools/market-research/` (git-ignored). **Nothing here is wired into the app**, and the
agents that need LLM/search API keys will not run without them.

## Installed

| Path | Upstream | Use for | Needs |
|---|---|---|---|
| `awesome-marketing-repos` | kokasexton/awesome-marketing-repos | Curated index of open-source marketing/growth tooling and skill packs. Start here to find adjacent tools. | — (reference) |
| `Awesome-Marketing-Science` | shakostats/Awesome-Marketing-Science | MMM, attribution, causal inference, geo experiments — measurement, once a market is chosen. | — (reference); R/Python for many entries |
| `awesome-market-intelligence` | IntelCue/awesome-market-intelligence | Market sizing, industry research, trend sources, free data lists. | — (reference) |
| `gpt-researcher` | assafelovic/gpt-researcher | Deep research reports with citations for candidate niches ("AI tools for Nigerian logistics SMEs", "aso-ebi order automation demand"). | `OPENAI_API_KEY` (or compatible) + a retriever key such as `TAVILY_API_KEY`, `BRAVE_API_KEY`; see `.env.example` |
| `storm` | stanford-oval/storm | Multi-perspective, Wikipedia-style reports for competitive/market mapping. | `OPENAI_API_KEY` (see `.env` in README) |
| `autonomous-market-research` | gquthier/autonomous-market-research | Agency-style research skill: competitor teardowns, psychographics, Meta Ads Library, strategy docs. **No API keys required.** | Claude Code/Codex skill loader; public Meta Ads Library only |
| `trend-opportunity-radar` | datou202307-design/trend-opportunity-radar | One topic × one platform social-listening/demand-signal skill (X, YouTube, Reddit…); emits local HTML/MD/JSON reports with counterexamples. Candidate-quality v0.14.1; **does not predict demand/revenue** — use it to spot signals and shape interviews, not to "validate" a niche on its own. MIT, Python 3. | Clone included; optionally `npx skills add datou202307-design/trend-opportunity-radar -g` to register as an agent skill |
| `edsl` | expectedparrot/edsl | Design and run AI-powered surveys / synthetic-agent studies of prospective niches. | `pip install edsl`, study run via coding agent (see README); model API keys / Expected Parrot account for live runs |

## Recommended niche search workflow

1. **Define candidates** — 3–7 verticals you have warm access to (e.g. Lagos logistics/haulage,
   property managers, clinics/labs, aso-ebi ateliers, NPFL clubs/content).
2. **Desk scan** — browse the three `awesome-*` lists; pull free sizing sources (NBS, SMEDAN,
   industry associations, Google Trends, Meta Ads Library, Jumia/Trade data, Statista previews).
3. **Deep dive (optional)** — run `gpt-researcher` or `storm` per candidate for a cited report
   (market size, incumbents, gaps, pain points, channels). Needs API keys.
4. **Signal scan (no keys)** — point `trend-opportunity-radar` (or manually browse) at one platform per
   candidate — X/YouTube/Reddit/TikTok/Substack — to surface threads, complaints, and demand phrasing.
   Output is signals + counterexamples, not proof of willingness to pay.
5. **Ad-hoc agency scan (no keys)** — copy `autonomous-market-research/skills/gauthier-thiry-leadfactory-free-skills`
   into your agent's skills directory and ask for a research brief for your offer. Only public data.
6. **Synthetic validation (optional)** — use `edsl` to simulate survey responses from target personas
   (e.g. "Lagos fleet manager with 12 trucks, WhatsApp-first") to rank the weakest/strongest hypotheses.
   Treat synthetic results as hypothesis-generation, not proof.
7. **Field validation (mandatory)** — 20 interviews + ≥1 paid pilot. No model substitutes for a buyer
   wiring money. See README for the 30-day validation sprint.

## Not installed, deliberately

| Upstream | Why |
|---|---|
| `posthog/posthog`, `metabase/metabase`, `plausible/analytics`, `growthbook/growthbook` | Self-hosted apps (DB, queue, auth). With no Docker/Postgres here they're dead weight; add them later per-product. |
| `twentyhq/twenty`, `mautic/mautic`, `n8n-io/n8n` | Full CRM/automation products — useful after you have a pipeline. `n8n` runs standalone (`npx n8n`) without cloning. |
| GeoLift (R), Robyn (R), google/meridian, google/lightweight_mmm, uber/causalml | Measurement/MMM — relevant once you spend on ads. No R here; pruned to keep `tools/` lean. |
| `defineyou30/niche-finder-skill`, `mantank/demand-validation-skill`, `ReturnMyTime/startup-validator` | Unmaintained/low-signal idea-validation toys (≤9★, no or uncertain license). Their outputs duplicate step 2 with less rigour. |
| `pandich93/youtube-niche-finder`, `Umair706/amazon-omniscient` | Narrow to YouTube/Amazon FBA; need YouTube Data API / marketplace SP-API + Postgres. Only relevant if you commit to content or e-commerce products later. |

## Housekeeping

- Refresh clones: `cd tools/market-research && git -C <repo> pull` (they were `--depth 1`).
- Delete reclaimed space: `rm -rf tools/market-research` (everything is re-clonable from upstream).
- The tools are licensed by their upstreams (MIT/Apache/etc.); obey source licenses, robots.txt, ToS
  and local data-protection rules when researching. Meta Ads Library and public sources are the
  allowed path in `autonomous-market-research`; do not scrape private data or impersonate anyone.
