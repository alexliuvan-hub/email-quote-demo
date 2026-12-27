/**
 * Sample pricing for the quote demo. Every number here is a placeholder:
 * swap in the client's real rates before this goes on their site.
 */

export const PRICE_TABLE = {
  '25': { exterior: 275, screens: 50, interior: 100, tracks: 100 },
  '40': { exterior: 315, screens: 80, interior: 160, tracks: 160 },
  '60': { exterior: 345, screens: 100, interior: 195, tracks: 240 },
  '80': { exterior: 495, screens: 150, interior: 320, tracks: 320 },
  '100': { exterior: 595, screens: 200, interior: 400, tracks: 400 },
};

export const PRESSURE_TABLE = { driveway: 150, patio: 125, siding: 300 };

/** Taller homes cost more. Applies to windows and siding, not ground-level work. */
export const STORY_MULTIPLIER = { '1': 1, '2': 1.2, '3': 1.4 };

const roundTo5 = (n) => Math.round(n / 5) * 5;

/**
 * @param {{ windows: boolean, pressure: boolean, tier: string|null, stories: string,
 *   addOns: Record<string, boolean>, surfaces: Record<string, boolean> }} s
 * @returns {{ status: 'empty'|'custom'|'priced', total: number|null }}
 */
export function calculateQuote(s) {
  const multiplier = STORY_MULTIPLIER[s.stories] ?? 1;
  let total = 0;

  if (s.windows) {
    if (s.tier === '101+') return { status: 'custom', total: null };
    const rates = PRICE_TABLE[s.tier];
    if (!rates) return { status: 'empty', total: null };
    let windows = rates.exterior;
    for (const key of ['interior', 'screens', 'tracks']) {
      if (s.addOns[key]) windows += rates[key];
    }
    total += windows * multiplier;
  }

  if (s.pressure) {
    for (const key of Object.keys(PRESSURE_TABLE)) {
      if (s.surfaces[key]) total += PRESSURE_TABLE[key] * (key === 'siding' ? multiplier : 1);
    }
  }

  return total > 0 ? { status: 'priced', total: roundTo5(total) } : { status: 'empty', total: null };
}
