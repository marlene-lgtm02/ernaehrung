// Zyklus aus eingetragenen Periodentagen berechnen
// Annahme: Periodenstart = erster Tag einer Folge von Periodentagen (Lücke von mehr als 2 Tagen = neuer Zyklus).

const DAY = 86400000;
const toDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const diff = (a, b) => Math.round((toDate(a) - toDate(b)) / DAY);

export function cycleStarts(periodDays) {
  const days = [...new Set(periodDays)].sort();
  const starts = [];
  let prev = null;
  for (const d of days) {
    if (!prev || diff(d, prev) > 2) starts.push(d);
    prev = d;
  }
  return starts;
}

// Durchschnittliche Zykluslänge der letzten 6 Zyklen (sonst 28)
export function avgLength(starts) {
  const lens = [];
  for (let i = 1; i < starts.length; i++) {
    const l = diff(starts[i], starts[i - 1]);
    if (l >= 18 && l <= 45) lens.push(l);
  }
  const last = lens.slice(-6);
  return last.length ? Math.round(last.reduce((a, b) => a + b, 0) / last.length) : 28;
}

export const PHASES = {
  menstruation: {
    name: 'Menstruation',
    food: 'Eisenreiche Lebensmittel und ausreichend trinken. Etwas weniger Hunger ist häufig.',
    sport: 'Locker bewegen, Intensität nach Gefühl.'
  },
  follikel: {
    name: 'Follikelphase',
    food: 'Oft gute Energie und weniger Heißhunger, ein guter Zeitraum für das Defizit.',
    sport: 'Gute Phase für intensives Training und neue Höchstgewichte.'
  },
  ovulation: {
    name: 'Eisprung',
    food: 'Normal essen, auf Eiweiß achten.',
    sport: 'Leistungsfähigkeit meist hoch, beim Aufwärmen sorgfältig sein.'
  },
  luteal: {
    name: 'Lutealphase',
    food: 'Mehr Hunger ist häufig. Eiweiß und Ballaststoffe früh am Tag einplanen.',
    sport: 'Moderates Training, mehr Erholung einplanen.'
  }
};

// Phase für einen Tag. Rückgabe null, wenn noch keine Periode eingetragen ist.
export function phaseFor(day, periodDays) {
  const starts = cycleStarts(periodDays).filter((s) => s <= day);
  if (!starts.length) return null;
  const start = starts[starts.length - 1];
  const len = avgLength(cycleStarts(periodDays));
  const cycleDay = diff(day, start) + 1;
  const ovu = len - 14;
  const isPeriod = periodDays.includes(day);
  let key;
  if (isPeriod || cycleDay <= 5) key = 'menstruation';
  else if (cycleDay < ovu - 1) key = 'follikel';
  else if (cycleDay <= ovu + 1) key = 'ovulation';
  else key = 'luteal';
  const nextIn = len - cycleDay + 1;
  return { key, ...PHASES[key], cycleDay, length: len, nextIn, late: cycleDay > len };
}
