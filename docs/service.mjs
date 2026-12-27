// Show results from the Python HTTP drill. Browsers never start a local service.
export const runs = ['current', 'stale', 'missing'];

function requireRun(ok) {
  if (!ok) throw new Error('Incomplete or inconsistent recovery report');
}

function lap(state) {
  requireRun(state?.track === 'quarry' && state.weather === 'dry' && state.laps === 3);
  requireRun(Array.isArray(state.route) && state.route.length === 4 &&
    state.route.every((id, i) => id === 'ABCA'[i]));
  requireRun(state.best_ms?.['12'] === 85080 && Object.keys(state.best_ms).length === 2);
  const ms = state.best_ms['04'];
  requireRun(Number.isSafeInteger(ms) && ms > 0);
  return ms;
}

export function compareRuns(reports) {
  const result = {};
  for (const id of runs) {
    const r = reports?.[id];
    requireRun(r?.case === id && r.files === 5 && Array.isArray(r.missing));
    const before = lap(r.before);
    const after = r.after === null ? null : lap(r.after);
    if (id === 'missing') {
      requireRun(r.matched === 4 && r.missing.length === 1 && r.missing[0] === 'world/roads.csv');
      requireRun(after === null);
    } else {
      requireRun(r.matched === r.files && !r.missing.length && after !== null);
      requireRun(id === 'current' ? after === before : after > before);
    }
    requireRun(r.ok === (after === before) && before === reports.current.before.best_ms['04']);
    result[id] = {before, after, matched:r.matched, files:r.files, ok:r.ok};
  }
  return result;
}

// A shared, zoomed ruler keeps a given lap in the same position in every view.
export function lapScale(recovery) {
  const {before, after} = recovery.stale;
  const step = Math.ceil((after - before) / 3000) * 1000;
  const start = Math.max(0, Math.floor(before / step) * step - step);
  const count = Math.ceil((after - start) / step);
  const ticks = Array.from({length: count + 1}, (_, i) => (start + i * step) / 1000);
  return { ticks, percent: ms => ms === null ? null : 100 * (ms - start) / (count * step) };
}

export function seconds(ms, language) {
  return (ms / 1000).toLocaleString(language, {
    minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: false,
  }) + ' s';
}
