// Einstiegspunkt: Event- und Job-Empfehlungen mit den Standard-Teilbewertungen
import { rank } from './rank.js';
import { EVENT_SCORERS, excludeEvent } from './eventScorers.js';
import { JOB_SCORERS, excludeJob } from './jobScorers.js';

export function rankEvents(events, profile, { today }) {
  return rank(events, profile, { scorers: EVENT_SCORERS, exclude: excludeEvent, today });
}

// signals: Erfahrung aus dem Konto (null ohne Konto), siehe lib/signals.js
export function rankJobs(jobs, profile, { today, signals = null }) {
  return rank(jobs, profile, { scorers: JOB_SCORERS, exclude: excludeJob, today, signals, sourceOf: (j) => j.company_name });
}
