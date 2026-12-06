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
- No analysis engines (Hopper, Ghidra, IDA, JADX, Kuna) are configured yet. CLI commands that don't need a deep-analysis provider (e.g. `inspect-with-objdump`) work now.
- `npm run rea -- setup` registers REA as an MCP server in agent config files under your home directory (with backups). Review the plan before approving it; it is separate from analysis-engine installation.
- The Host's system Node (v22.22.3) is below REA's minimum, which is why the scripts bypass it. Do not rely on plain `npx rea-agents` here; it exits with an engine error.
