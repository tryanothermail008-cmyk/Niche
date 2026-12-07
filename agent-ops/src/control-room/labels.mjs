// Plain-words table for the Control Room (docs/control-room-guide.md "Plain words used on screen").
// Rule for new labels: if a feature needs a new technical word, add its plain label and its
// tap-to-explain sentence HERE first. A feature without a plain label is not ready to ship.
// Every screen must import labels from this file; screens may not invent wording.
export const LABELS = {
  appName: { text: 'TAXOPS CONTROL ROOM', explain: 'One private page that answers three questions: Is everything safe? Does anything need me? What happened today?' },
  tabToday: { text: 'Today', explain: 'Whether everything is safe, and whether anything needs you right now.' },
  tabApprove: { text: 'Approve', explain: 'Emails waiting for your yes or no — one at a time, with where each fact came from.' },
  tabReplies: { text: 'Replies', explain: 'What people wrote back, a simple label, and a suggested answer.' },
  tabMore: { text: 'More', explain: 'Companies, Safety, What we are learning, Activity history, Rules and agents, Scoreboard, Settings. Later phases.' },
  statusAllClear: { text: 'All clear', explain: 'Nothing needs you. If nothing is red, you can close this page.' },
  statusCheckSoon: { text: 'Check soon', explain: 'Something wants your attention today. Look when convenient, same day.' },
  statusNeedsYouNow: { text: 'Needs you now', explain: 'A person must act first. Open it straight away.' },
  statusPaused: { text: 'Paused', explain: 'The system is not sending. Check that this is what you want.' },
  modePractice: { text: 'PRACTICE ONLY', explain: 'In practice mode, emails are written and checked but nothing is sent to anyone.' },
  modeLive: { text: 'LIVE SENDING', explain: 'Real emails are being sent. Every email still passes the same safety checks.' },
  levelLabel: { text: (n) => `Level ${n}`, explain: 'How much the system may do without asking you. Level 1 means you approve every email.' },
  levelMeaning: { 0: 'The system only drafts and checks. You do everything yourself.', 1: 'You approve every email before it goes out.', 2: 'The system may send approved-type emails without asking each time.', 3: 'The system handles the routine end to end; you handle what needs a person.' },
  sendingOn: { text: 'Sending: ON', explain: 'The system is allowed to send, within the daily limit and sending hours.' },
  sendingPaused: { text: 'Sending: PAUSED', explain: 'No email goes out and no automatic replies go out. Reading and alerting continue. Nothing is deleted.' },
  sendingHoursOpen: { text: 'Sending hours: open until 17:30', explain: 'Emails only go out Monday to Friday, 07:30 to 17:30 Lagos time.' },
  sendingHoursClosed: { text: 'Sending hours: closed', explain: 'Emails only go out Monday to Friday, 07:30 to 17:30 Lagos time. They queue until then.' },
  needsYou: { text: 'NEEDS YOU', explain: 'Everything here needs a person. Oldest first, at most ten at a time. Handle these first.' },
  needsYouEmpty: { text: 'Nothing needs you right now.', explain: 'A quiet list is a real state. Close the page with confidence.' },
  todaySoFar: { text: 'TODAY SO FAR', explain: 'Five numbers, each against its limit. No graphs.' },
  emailsSent: { text: 'Emails sent', explain: 'How many emails went out today, against today’s limit.' },
  dailyLimit: { text: 'daily limit', explain: 'The most emails allowed today. It starts small and grows only on clean results.' },
  repliesReceived: { text: 'Replies received', explain: 'How many people wrote back today.' },
  emailsUndeliverable: { text: 'Emails that could not be delivered', explain: 'The address did not work. Temporary problems are tried once more; bad addresses are removed.' },
  optOuts: { text: 'Asked us to stop', explain: 'This person or company asked not to be contacted again. They are never contacted again.' },
  health: { text: 'HEALTH', explain: 'Two ticks: the mailbox is working and the agents are running. If either fails, the status line turns red.' },
  mailboxWorking: { text: 'Mailbox: working', explain: 'The system checked the mailbox and it answered.' },
  mailboxNotWorking: { text: 'Mailbox: needs attention', explain: 'The system could not check the mailbox recently. Until it is fixed, assume answers are arriving unseen.' },
  agentsRunning: { text: 'Agents: running', explain: 'The background helpers checked in within the last 15 minutes.' },
  agentsNotRunning: { text: 'Agents: needs attention', explain: 'A background helper has not checked in within 15 minutes. Sending is paused until it is fixed.' },
  lastCheck: { text: 'Last check', explain: 'How long ago the system confirmed everything is running.' },
  pauseButton: { text: 'PAUSE EVERYTHING', explain: 'Stops all sending and automatic replies at once. Nothing is deleted. You and your named deputy can press it.' },
  pauseConfirm: { text: 'Pause now?', explain: 'One tap here stops all sending. The system keeps reading and alerting.' },
  resumeButton: { text: 'Resume', explain: 'Starts sending again. You only, and you must tick that you have checked why it paused.' },
  resumeCheck: { text: 'I have checked why it paused', explain: 'The reason for the pause is shown next to this tick. You must check it before sending resumes.' },
  sendEmailButton: { text: 'Send', explain: 'Sends this one approved email now, if every safety check passes. Shows who it goes to and the full text first.' },
  editEmailButton: { text: 'Edit', explain: 'Change the subject or the words. Nothing is sent by editing. The checks run again before anything goes out.' },
  rejectEmailButton: { text: 'Reject', explain: 'Throws this draft away and records why. Nothing is sent.' },
  approveEmailButton: { text: 'Approve', explain: 'Marks this email approved. It goes out only if you also send, and only if the safety checks pass.' },
  checksPassed: { text: 'Checks passed', explain: 'This email passed every safety check: right person, not on the do-not-contact list, facts from your notes or marked as estimates, within the daily limit and sending hours.' },
  problemFound: { text: 'Problem found', explain: 'This email failed a safety check. The reason is written below in plain words. Fix it or reject it — it cannot be sent as it is.' },
  companyNotes: { text: 'Company notes', explain: 'What we found about the company, with the source of each fact.' },
  ourEstimate: { text: 'Our estimate', explain: 'Not a confirmed fact; shown with how we got it.' },
  fitScore: { text: 'Fit score', explain: 'How well the company matches who we help.' },
  twoVersions: { text: 'Two versions being compared', explain: 'We try two wordings to see which gets more replies.' },
  replyWantsCall: { text: 'Wants a call', explain: 'The person is asking for a call or a meeting.' },
  replyQuestion: { text: 'Asking a question', explain: 'The person asked a question. A suggested answer is ready or the drafts list has one.' },
  replyPricing: { text: 'Asking about cost', explain: 'The person asked what this costs. The reply gives the diagnostic band only and never a promise.' },
  replyInterested: { text: 'Interested', explain: 'The person sounds interested in going ahead.' },
  replyNotNow: { text: 'Not now', explain: 'The person asked you to check back later or said not now.' },
  replyStop: { text: 'Stop contacting me', explain: 'This person or company asked not to be contacted. They are never contacted again.' },
  replySenior: { text: 'Needs a senior person', explain: 'The system will not handle this itself. It is pinned at the top for you.' },
  replyOutOfOffice: { text: 'Out of office', explain: 'An automatic reply. No answer is sent until the person returns.' },
  replyOther: { text: 'Other', explain: 'It is not clear enough to label with confidence. It waits for you.' },
  markDoneButton: { text: 'Mark done', explain: 'You have handled this reply. It leaves the needs-you list.' },
  addStopButton: { text: 'Add to do-not-contact list', explain: 'Stops all future contact with this person and company, instantly and forever. Takes effect immediately.' },
  draftAnswersButton: { text: 'Draft answers for new replies', explain: 'Writes suggested answers for replies that can be answered from approved material. Nothing is sent — drafts wait for you in Approve.' },
  helpButton: { text: 'Help', explain: 'Three lines explaining what this screen does and what you should do.' },
  showMore: { text: 'Show more', explain: 'Show the rest of this list, ten at a time.' },
  offlineBanner: { text: 'No connection', explain: 'The page could not reach the system. This is usually a weak signal — reload when you have one bar.' },
  pausedByYou: { text: 'Paused by you', explain: 'You pressed Pause everything. The system keeps reading and alerting. Nothing is deleted.' },
  safetyTitle: { text: 'Safety', explain: 'Protection and limits in one place: who we never contact, what was stopped, and the times the system chose to be more careful.' },
  safetyLimitsNote: { text: 'Safety limits cannot be changed here.', explain: 'Changing the sending limit, opening sending hours, switching off checks or going live happens in the Rules document and the settings you control directly — never from this screen.' },
  doNotContactList: { text: 'Do-not-contact list', explain: 'People and companies we must never contact again. Entries take effect the moment they are added.' },
  addToListButton: { text: 'Add to the list', explain: 'Stops all future contact with this person or company, instantly.' },
  removeFromListButton: { text: 'Remove from the list', explain: 'Allows contact again. You must type the person’s written permission note. This is rarely used.' },
  removeNoteLabel: { text: 'Their written permission (quote it, or say where it is)', explain: 'Removal needs a record of the person’s written permission, who asked, and when. Without it, the entry stays.' },
  removeConfirmButton: { text: 'Remove (only with their written permission)', explain: 'Removes this entry from the do-not-contact list and records who allowed it and why. It is one of the few irreversible-feeling actions — think twice.' },
  listScopePerson: { text: 'Person', explain: 'This individual may never be contacted again.' },
  listScopeCompany: { text: 'Company', explain: 'Nobody at this company may be contacted again.' },
  listScopeDomain: { text: 'Website domain', explain: 'Nobody at addresses on this website domain may be contacted again.' },
  blockedActions: { text: 'Blocked actions', explain: 'Times the system stopped an email or action because it failed a safety check. Nothing gets through silently.' },
  blockedEmpty: { text: 'No blocked actions yet.', explain: 'When a check stops something, it is recorded here — before, not after.' },
  slowDowns: { text: 'Times the system slowed itself down', explain: 'The system moved itself to a safer level because something looked wrong. Sending pauses until you look and resume.' },
  noSlowDowns: { text: 'No slow-downs so far.', explain: 'This is good. The system only slows down when one of its safety signals trips.' },
  identityChecks: { text: 'Email identity checks', explain: 'Proof that emails really come from us. If these fail, sending stops.' },
  identityOk: { text: 'Passing', explain: 'Our sending address passed the email identity checks just now.' },
  identityFailed: { text: 'Problem found', explain: 'One of the identity checks failed. Sending will stop until this is fixed.' },
  identityNotRun: { text: 'Not checked yet on this device', explain: 'Press “Run check now” to check our sending address against the identity records right now.' },
  runIdentityCheck: { text: 'Run check now', explain: 'Checks that our emails are provably from us. It answers immediately and records the result.' },
  phoneAlertsActive: { text: 'Phone alerts: on', explain: 'Urgent items are pushed to your phone through the bridge you connected. Routine items stay in the daily summary.' },
  phoneAlertsOff: { text: 'Phone alerts: not connected yet', explain: 'Alerts are being kept in the local diary only, so nothing is reaching your phone yet. The founder connects the phone bridge in the settings file on this machine and runs the alerts test — nothing shows as on until a real message is delivered.' },
  acknowledgeAlert: { text: 'Acknowledge', explain: 'You have seen this. It stops the repeated reminders. It does not approve anything or change anything.' },
  alertTestLine: { text: 'Test alert', explain: 'Sends a harmless test item to your phone channel. It says clearly that it is a test.' },
};

// Banned technical terms — the plain-words audit test fails if any appears in screen text.
// (The tap-to-explain strings above may reference concepts in plain words only, never these tokens.)
export const BANNED_TERMS = [
  'DRY_RUN', 'kill switch', 'suppression', 'classifier', 'confidence', 'DMARC', 'DKIM', 'SPF',
  'heartbeat', 'autopilot', 'governor', 'demotion', 'ICP', 'dossier', 'SMTP', 'LLM', 'IMAP', 'DNS',
  'audit log', 'bounce', 'opt-out', 'escalation', 'playbook', 'variant', 'autonomy', 'demote',
  'assertSendable', 'node --test', 'JSONL', 'API key', 'webhook', 'OAuth', 'webauthn',
];

export const plain = (key, ...args) => {
  const entry = LABELS[key];
  if (!entry) throw new Error(`Missing plain-words label: ${key} — add it to labels.mjs first (with its tap-to-explain line)`);
  return typeof entry.text === 'function' ? entry.text(...args) : entry.text;
};
export const explain = (key) => {
  const entry = LABELS[key];
  if (!entry) throw new Error(`Missing plain-words explain: ${key}`);
  return entry.explain;
};
