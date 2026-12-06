import { importCsv, discover } from './prospecting.mjs'; import { researchLeads } from './research.mjs'; import { scoreLeads } from './scoring.mjs'; import { draftOutbound } from './copywriter.mjs'; import { bumps } from './nurture.mjs';
export async function runPipeline({ csv, web = false, draftLimit = 10 }) {
  const out = { csv: null, discovery: null, research: null, scoring: null, drafts: null, bumps: null };
  if (csv) out.csv = await importCsv(csv);
  if (web) out.discovery = await discover(web, { web: true });
  out.research = await researchLeads({ web });
  out.scoring = scoreLeads();
  out.drafts = await draftOutbound({ limit: draftLimit });
  out.bumps = bumps();
  return out;
}
