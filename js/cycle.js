// Zyklus aus Periodentagen und Körpersignalen bestimmen.
// Periodenstart = erster Tag einer Folge von Periodentagen (Lücke von mehr als 2 Tagen = neuer Zyklus).
// Bei unregelmäßigem Zyklus zählen vor allem Zervixschleim und Körpersignale, nicht die Tageszahl.

const DAY = 86400000;
const toDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const diff = (a, b) => Math.round((toDate(a) - toDate(b)) / DAY);

export const MUCUS = [
  ['trocken', 'trocken', 'nichts zu sehen oder fühlen'],
  ['klebrig', 'klebrig', 'wenig, dicklich, bröckelig'],
  ['cremig', 'cremig', 'weißlich, feucht, wie Lotion'],
  ['spinnbar', 'spinnbar', 'klar, dehnbar wie rohes Eiweiß']
];
// Signale, die typischerweise in der zweiten Zyklushälfte auftreten
export const LUTEAL_SIGNS = ['Heißhunger', 'Gereizt', 'Stimmungstief', 'Stimmungsschwankungen', 'Brustspannen', 'Blähbauch', 'Unreine Haut', 'Müde'];
// Signale rund um den Eisprung
export const OVU_SIGNS = ['Ziehen einseitig', 'Viel Energie', 'Mehr Lust'];
export const OTHER_SIGNS = ['Unterleibsziehen', 'Kopfschmerzen'];
export const SIGNS = [...LUTEAL_SIGNS, ...OVU_SIGNS, ...OTHER_SIGNS];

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

function lengths(starts) {
  const lens = [];
  for (let i = 1; i < starts.length; i++) {
    const l = diff(starts[i], starts[i - 1]);
    if (l >= 15 && l <= 90) lens.push(l);
  }
  return lens.slice(-6);
}

// Durchschnittliche Zykluslänge der letzten 6 Zyklen (sonst 28)
export function avgLength(starts) {
  const last = lengths(starts);
  return last.length ? Math.round(last.reduce((a, b) => a + b, 0) / last.length) : 28;
}

// Regelmäßig = mindestens 3 bekannte Zyklen, die höchstens 7 Tage auseinanderliegen
export function isRegular(starts) {
  const l = lengths(starts);
  return l.length >= 3 && Math.max(...l) - Math.min(...l) <= 7;
}

export const PHASES = {
  menstruation: {
    name: 'Menstruation',
    food: 'Eisenreiche Lebensmittel und ausreichend trinken. Etwas weniger Hunger ist häufig.',
    sport: 'Locker bewegen, Intensität nach Gefühl.',
    normal: 'Müdigkeit, Unterleibsziehen, Kopfschmerzen und weniger Energie, vor allem an den ersten Tagen.',
    watch: 'Ab etwa Tag 3 bis 4 steigt die Energie meist wieder.'
  },
  follikel: {
    name: 'Follikelphase',
    food: 'Oft gute Energie und weniger Heißhunger, ein guter Zeitraum für das Defizit.',
    sport: 'Gute Phase für intensives Training und neue Höchstgewichte.',
    normal: 'Energie und Stimmung steigen, weniger Heißhunger, die Haut ist eher ruhig. Der Schleim ist trocken oder klebrig.',
    watch: 'Wird der Schleim cremig und feucht, naht der Eisprung. Bei unregelmäßigem Zyklus kann diese Phase unterschiedlich lang sein.'
  },
  ovulation: {
    name: 'Rund um den Eisprung',
    food: 'Normal essen, auf Eiweiß achten.',
    sport: 'Leistungsfähigkeit meist hoch, beim Aufwärmen sorgfältig sein.',
    normal: 'Klarer, spinnbarer Schleim, viel Energie, mehr Lust, manchmal ein einseitiges Ziehen im Unterbauch.',
    watch: 'Der letzte Tag mit spinnbarem Schleim ist der Höhepunkt. Etwa drei Tage danach beginnt die Lutealphase.'
  },
  luteal: {
    name: 'Lutealphase',
    food: 'Mehr Hunger ist häufig. Eiweiß und Ballaststoffe früh am Tag einplanen.',
    sport: 'Moderates Training, mehr Erholung einplanen.',
    normal: 'Der Schleim wird wieder trocken oder klebrig, der Hunger steigt. Gegen Ende sind Brustspannen, Blähbauch, Gereiztheit, Stimmungstief, unreine Haut und Müdigkeit häufig.',
    watch: 'Diese Signale kündigen meist die nächste Periode an. Die Lutealphase dauert ziemlich gleichbleibend etwa 12 bis 14 Tage.'
  }
};

// Phase für einen Tag. logs: [{ day, mucus, cycle_signs }]. Rückgabe null ohne eingetragene Periode.
export function phaseFor(day, periodDays, logs = []) {
  const allStarts = cycleStarts(periodDays);
  const starts = allStarts.filter((s) => s <= day);
  if (!starts.length) return null;
  const start = starts[starts.length - 1];
  const regular = isRegular(allStarts);
  const len = avgLength(allStarts);
  const cycleDay = diff(day, start) + 1;
  const inCycle = logs.filter((l) => l.day >= start && l.day <= day);

  // Periodenblock: zusammenhängende Periodentage ab Start
  let periodEnd = start;
  while (periodDays.includes(isoAdd(periodEnd, 1)) || periodDays.includes(isoAdd(periodEnd, 2))) {
    periodEnd = periodDays.includes(isoAdd(periodEnd, 1)) ? isoAdd(periodEnd, 1) : isoAdd(periodEnd, 2);
  }

  let key, basis, nextIn = null;
  const peak = [...inCycle].reverse().find((l) => l.mucus === 'spinnbar' && l.day > periodEnd)?.day;
  const recent = (n) => inCycle.filter((l) => diff(day, l.day) < n && l.day > periodEnd);
  const fertileNow = recent(2).some((l) => l.mucus === 'cremig' || l.mucus === 'spinnbar');
  const lutealSignDays = recent(5).filter((l) => (l.cycle_signs || []).some((s) => LUTEAL_SIGNS.includes(s)));
  const lutealSignCount = recent(5).reduce((a, l) => a + (l.cycle_signs || []).filter((s) => LUTEAL_SIGNS.includes(s)).length, 0);
  const ovuSign = recent(2).some((l) => (l.cycle_signs || []).some((s) => OVU_SIGNS.includes(s)));

  if (day <= periodEnd || (periodDays.includes(day))) {
    key = 'menstruation'; basis = 'eingetragene Periode';
  } else if (peak && diff(day, peak) >= 4) {
    key = 'luteal'; basis = 'Zervixschleim (Höhepunkt am ' + short(peak) + ')';
    nextIn = Math.max(0, diff(isoAdd(peak, 14), day));
  } else if (peak || fertileNow) {
    key = 'ovulation'; basis = 'Zervixschleim';
  } else if (lutealSignDays.length >= 2 && lutealSignCount >= 3 && cycleDay > 10) {
    key = 'luteal'; basis = 'Körpersignale der letzten Tage (vermutet)';
  } else if (ovuSign && cycleDay > 8) {
    key = 'ovulation'; basis = 'Körpersignale (vermutet)';
  } else if (!regular && recent(3).some((l) => l.mucus === 'trocken' || l.mucus === 'klebrig') && !(lutealSignDays.length >= 2)) {
    key = 'follikel'; basis = 'Zervixschleim (noch trocken)';
  } else {
    // Schätzung über die Zykluslänge; bei unregelmäßigem Zyklus nur grob
    const ovu = len - 14;
    key = cycleDay < ovu - 1 ? 'follikel' : cycleDay <= ovu + 1 ? 'ovulation' : 'luteal';
    basis = regular ? 'durchschnittliche Zykluslänge (geschätzt)' : 'Zykluslänge, grob geschätzt. Signale machen es genauer';
    nextIn = regular ? len - cycleDay + 1 : null;
  }
  return { key, ...PHASES[key], cycleDay, length: len, regular, estimated: /geschätzt|vermutet/.test(basis), basis, nextIn, late: cycleDay > len };
}

function isoAdd(iso, n) {
  const d = toDate(iso); d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const short = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
