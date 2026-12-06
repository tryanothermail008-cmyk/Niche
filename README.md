# Niche

Hosts [REA: Reverse Engineer Anything](https://github.com/morluto/rea) (`rea-agents`) as a project-local tool.

## Install

```bash
npm install
```

REA requires Node.js `^22.23.4 || ^24.22.1 || >=26.12.1`. The system Node here is
too old, so this project pins the `node` package (v24) as a devDependency and the
npm scripts run REA with it. `npm install` creates `node_modules/.bin/rea` as well.

## Usage

```bash
npm run rea -- --help                     # REA CLI help
npm run rea -- doctor --json              # readiness check (read-only)
npm run rea -- inspect-with-objdump /usr/bin/true file_headers --json
npm run rea -- setup                      # interactive agent MCP registration (writes client config)
npm run rea -- uninstall                  # remove REA-owned agent registration
```

Equivalent direct invocation: `node_modules/node/bin/node node_modules/rea-agents/scripts/rea.mjs <command>`.

## Notes

- `rea-agents@7.0.0` is the current published release. Check readiness any time with `npm run rea:doctor` / `npm run rea -- doctor`.
- Claude Code is registered: `~/.claude.json` has `mcpServers.rea` pointing at `node_modules/.bin/node node_modules/.bin/rea mcp`, and the REA skill is installed under `~/.claude/skills/reverse-engineer-anything` (skill v63, 274 tools). Scoped check: `npm run rea -- doctor --client claude_code --skill --json` — `healthy: true`. Restart Claude Code to load it.
- The registration points into this checkout's `node_modules`, so don't move/delete the repo or `node_modules` without re-running `npm run rea -- setup --client claude_code --yes`.
- No analysis engines (Hopper, Ghidra, IDA, JADX, Kuna) are configured. The objdump-backed inspection commands work now; deep analysis needs one of these engines.
- `npm run rea -- uninstall` removes REA-owned Claude Code registration and skill files.
- `tools/market-research/` (git-ignored) holds shallow clones of open-source market-research tools for niche discovery — see `docs/market-research-tools.md`. They are optional, need API keys for live deep-research runs, and are not wired into the app.
- The host's system Node (v22.22.3) is below REA's minimum, which is why the scripts bypass it. Don't rely on plain `npx rea-agents` here; it exits with an engine error.

## AgentOps (Nigeria TaxOps outbound machine)

`agent-ops/` is a human-in-the-loop agentic sales-ops system for the 2026 Nigerian e-invoicing/tax-recovery wedge: Prospecting → Research → Scoring → Copywriter → Approval-gated Outreach → Inbox triage → FAQ Responder → Nurture → Reporting.

```bash
npm run agents:demo    # full dry-run on fictional sample leads
npm run agents:test    # unit tests
npm run agents         # CLI help
```

Drafts-only by default (`DRY_RUN=true`), every email needs CLI approval, banned phrases and opt-outs are enforced in code. See `agent-ops/README.md`.

- Target list method, FY2025 enforcement factsheet and verified seed: `docs/taxops-target-list.md` (agent-ops imports `agent-ops/data/targets-verified-public.csv`).
