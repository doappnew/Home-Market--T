export function periodKeys(by, now = new Date()) {
  const keys = [];
  let y = now.getUTCFullYear(), m = now.getUTCMonth();
  if (by === 'semester') {
    let h = m < 6 ? 0 : 1;
    for (let i = 0; i < 6; i++) { keys.unshift(`${y}-S${h + 1}`); if (--h < 0) { h = 1; y--; } }
  } else {
    for (let i = 0; i < 12; i++) { keys.unshift(`${y}-${String(m + 1).padStart(2, '0')}`); if (--m < 0) { m = 11; y--; } }
  }
  return keys;
}
export function periodOf(by, iso) {
  const d = new Date(iso);
  const y = d.getUTCFullYear(), m = d.getUTCMonth();
  return by === 'semester' ? `${y}-S${m < 6 ? 1 : 2}` : `${y}-${String(m + 1).padStart(2, '0')}`;
}
