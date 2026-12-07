import fs from 'node:fs'; import path from 'node:path';
import { config } from './config.mjs';
const p = (name) => path.join(config.dataDir, name);
export function ensureDirs() { for (const d of [config.dataDir, config.inboxDir, config.outboxDir, path.join(config.root, 'agent-ops', 'logs')]) fs.mkdirSync(d, { recursive: true }); }
export function readJson(file, fallback) { const fp = p(file); if (!fs.existsSync(fp)) return fallback; try { return JSON.parse(fs.readFileSync(fp, 'utf8')); } catch { return fallback; } }
export function writeJsonAtomic(file, value) { ensureDirs(); const fp = p(file); const tmp = fp + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(value, null, 2)); fs.renameSync(tmp, fp); }
export function appendJsonl(file, obj) { ensureDirs(); fs.appendFileSync(p(file), JSON.stringify(obj) + '\n'); }
export function readJsonl(file) { const fp = p(file); if (!fs.existsSync(fp)) return []; return fs.readFileSync(fp, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)); }
export function writeJsonl(file, rows) { ensureDirs(); const tmp = p(file) + '.tmp'; fs.writeFileSync(tmp, rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '')); fs.renameSync(tmp, p(file)); }
export const leadKey = (l) => (l.domain || (l.website || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '') || l.email_domain || l.company || '').toLowerCase().trim();
export function loadLeads() { return readJson('leads.json', []); }
export function saveLeads(leads) { writeJsonAtomic('leads.json', leads); }
export function loadEvents() { return readJsonl('events.jsonl'); }
export function logEvent(evt) { appendJsonl('events.jsonl', { at: new Date().toISOString(), ...evt }); }
