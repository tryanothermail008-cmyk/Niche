import { loadLeads, saveLeads, logEvent } from '../store.mjs'; import { config } from '../config.mjs';
import { isSuppressed } from '../suppression.mjs';
const days = (a, b) => (Date.parse(a) - Date.parse(b)) / 86400000;
export function bumps({ now = new Date() } = {}) {
  const leads = loadLeads(); const pending = [];
  for (const lead of leads) {
    if (lead.opted_out || lead.do_not_contact) continue;
    if (isSuppressed({ email: lead.contact_email, domain: lead.domain, company: lead.company }).suppressed) continue;
    if (lead.stage !== 'sent') continue;
    const sent = lead.thread.find(m => m.direction === 'out'); if (!sent) continue;
    const followUps = lead.drafts.filter(d => d.kind === 'bump').length;
    if (followUps >= 2) continue;
    const age = days(now.toISOString(), sent.at);
    if (followUps === 0 && age >= 3) pending.push([lead, 'bump1']);
    else if (followUps === 1 && age >= 8) pending.push([lead, 'bump2']);
  }
  const made = [];
  for (const [lead, kind] of pending) {
    const body = kind === 'bump1'
      ? `Hi ${(lead.contact_name || '').trim().split(/\s+/)[0] || 'there'} — floating this up once more. The one-page audit usually lands in 45 minutes of your time and ${lead.invoice_volume_monthly > 4000 ? 'with your invoice volume' : 'for your profile'} it tends to pay for itself in the first recovered credit batch.\n\nIf relevant, reply "audit" and I'll send the 3 bullets we need from you (buyer TINs + last month's rejection emails).\n\n${config.senderName}`
      : `Last note from me, promise. If your finance team hasn't looked at TIN-matched invoice clearance yet, the two highest-leverage fixes are: (1) customer-TIN master check before issuing, (2) rejected-invoice resubmission within 7 days. Happy to send a checklist — otherwise I'll close the loop here.\n\n${config.senderName} — ${config.companyName}\nReply "stop" to opt out.`;
    const draft = { id: `bump_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, kind: 'bump', lead_id: lead.id, to: lead.contact_email || '', subject: `Re: ${lead.company}`, body, status: 'pending_approval', created_at: new Date().toISOString() };
    lead.drafts.push(draft); made.push({ id: draft.id, lead: lead.company, kind });
    logEvent({ kind: 'nurture.drafted', lead: lead.company, followUp: kind });
  }
  saveLeads(leads);
  return { pending: made, leads };
}
