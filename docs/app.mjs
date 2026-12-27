import { inspect, trackPlan } from './engine.mjs';
import { compareRuns, lapScale, runs, seconds } from './service.mjs';
import { drawTrack } from './track.mjs';

const $ = id => document.getElementById(id);
const words = {
  en: {
    service: 'Restart check', serviceTitle: 'Did the lap record survive?',
    serviceSub: 'Choose a backup to see the lap time a fresh process read from the restored save.',
    difference: 'Time difference', track: 'Quarry · Track map', lapUnit: 'laps',
    roads: 'road links', route: 'A → B → C → A', reference: 'Dashed = original',
    grid: 'Checkpoint positions (x, y) in metres', gravel: 'Dotted line = gravel',
    current: 'Latest', stale: 'Older', incomplete: 'Incomplete',
    runError: 'The restart report is missing or inconsistent. Run the Python drill locally.',
    car: 'Car 04 · Best lap', before: 'Before shutdown', after: 'After restart',
    hashCheck: 'Matching files', boot: 'Race service', saved: 'Record recovered',
    blocked: 'Blocked', yes: 'Yes', no: 'No', unknown: 'No restart',
    report: 'Results (JSON)', instructions: 'How it works',
    serviceNote: 'Results from the local Python drill. This page does not start a service.',
    serviceExplain: 'Use Git and Python 3.11 or newer. The temporary HTTP service runs on your computer at 127.0.0.1.',
    expectedFail: 'This example deliberately fails the check and exits with code 1.',
    outcomes: {
      current: ['Record recovered', 'The backup includes the new lap. A fresh process read the same race, route and times from the restored files.'],
      stale: ['Record lost', 'All files match the backup, but it was taken before the record lap. The service started with the old time.'],
      missing: ['Restart blocked', 'The backup lacks world/roads.csv. Without the roads, the checkpoints do not form a track.'],
    },
    title: 'Which backup is intact?',
    sub: 'Pick a racing game save. Your browser compares the ZIP with the original files.',
    files: 'File check', expand: 'Select a file for SHA-256.', manifest: 'Original hashes',
    note: 'Only sample files are checked. Nothing is uploaded.', local: 'Run locally',
    explain: 'Run all three examples with Git and Python 3.11 or newer. Python restores each ZIP in a temporary folder, then reads the files back.',
    copy: 'Copy commands', copied: 'Copied', guide: 'Test your own ZIP',
    ok: 'Match', changed: 'Changed', missing: 'Missing', extra: 'Extra', expected: 'Original', actual: 'Backup',
    matched: (x, y) => x + ' of ' + y + ' files match',
    success: 'All files match', pass: 'Every file matches the original. Try a different backup to see what a missing file or a single changed byte looks like.',
    lost: 'One file is missing', road: 'The track has checkpoints but no roads. Recover world/roads.csv from a complete backup.',
    edit: 'One file changed', laps: 'The race now has 8 laps instead of 3. The settings file is still 39 bytes long. Its checksum caught the change.',
    error: 'Could not verify the sample ZIPs. Check your connection and reload over HTTPS or localhost.',
    limited: 'Select and copy the commands above.', unavailable: 'No file',
  },
  de: {
    service: 'Neustart', serviceTitle: 'Bleibt die Bestzeit erhalten?',
    serviceSub: 'Wähle ein Backup und sieh nach, welche Zeit der Renndienst nach dem Neustart meldet.',
    difference: 'Zeitunterschied', track: 'Quarry · Streckenplan', lapUnit: 'Runden',
    roads: 'Verbindungen', route: 'A → B → C → A', reference: 'Gestrichelt = Original',
    grid: 'Kontrollpunkte (x, y) in Metern', gravel: 'Gepunktet = Schotter',
    current: 'Aktuell', stale: 'Älter', incomplete: 'Lückenhaft',
    runError: 'Der Bericht fehlt oder ist widersprüchlich. Starte die Übung lokal mit Python.',
    car: 'Auto 04 · Bestzeit', before: 'Vor dem Stopp', after: 'Nach dem Neustart',
    hashCheck: 'Identische Dateien', boot: 'Renndienst', saved: 'Rekord erhalten',
    blocked: 'Blockiert', yes: 'Ja', no: 'Nein', unknown: 'Kein Neustart',
    report: 'Ergebnisse (JSON)', instructions: 'So funktioniert es',
    serviceNote: 'Ergebnisse der lokalen Python-Übung. Im Browser startet kein Dienst.',
    serviceExplain: 'Du brauchst Git und Python ab 3.11. Der kurze HTTP-Test läuft nur auf deinem Rechner unter 127.0.0.1.',
    expectedFail: 'Bei diesem Beispiel schlägt die Prüfung absichtlich mit Rückgabecode 1 fehl.',
    outcomes: {
      current: ['Bestzeit erhalten', 'Im Backup steckt die neue Bestzeit. Nach dem Neustart stimmen auch Strecke, Runden und alle weiteren Zeiten.'],
      stale: ['Bestzeit verloren', 'Alle Dateien passen zum Backup. Es entstand aber vor der Rekordrunde. Der Dienst startet mit der alten Zeit.'],
      missing: ['Neustart blockiert', 'Im Backup fehlt world/roads.csv. Ohne die Straßen ergeben die Kontrollpunkte keine befahrbare Strecke.'],
    },
    title: 'Welches Backup ist intakt?',
    sub: 'Wähle einen Spielstand. Dein Browser vergleicht die ZIP-Datei mit dem Original.',
    files: 'Dateiprüfung', expand: 'Datei für SHA-256 öffnen.', manifest: 'Prüfsummen',
    note: 'Nur Beispieldateien. Es wird nichts hochgeladen.', local: 'Lokal testen',
    explain: 'Starte die drei Beispiele mit Git und Python ab 3.11. Python stellt jede ZIP-Datei in einem temporären Ordner wieder her und liest die Dateien erneut ein.',
    copy: 'Befehle kopieren', copied: 'Kopiert', guide: 'Eigene ZIP prüfen',
    ok: 'Identisch', changed: 'Geändert', missing: 'Fehlt', extra: 'Zusätzlich', expected: 'Original', actual: 'Backup',
    matched: (x, y) => x + ' von ' + y + ' Dateien identisch',
    success: 'Alle Dateien stimmen', pass: 'Jede Datei stimmt mit dem Original überein. Probiere ein anderes Backup aus, um den Unterschied zu sehen.',
    lost: 'Eine Datei fehlt', road: 'Die Strecke hat Kontrollpunkte, aber keine Straßen. Hol world/roads.csv aus einem vollständigen Backup zurück.',
    edit: 'Eine Datei verändert', laps: 'Das Rennen hat jetzt 8 statt 3 Runden. Die Datei ist weiter 39 Byte groß. Die Prüfsumme verrät die Änderung.',
    error: 'Prüfung fehlgeschlagen. Prüfe die Verbindung und lade die Seite über HTTPS oder localhost neu.',
    limited: 'Markiere und kopiere die Befehle oben.', unavailable: 'Keine Datei',
  },
};

const cases = ['clean', 'missing', 'changed'];
let language, choice, run;
let data, recovery;
const clone = 'git clone https://github.com/Onur160903/RestoreLab.git\ncd RestoreLab\npython restorelab.py ';
const repo = 'https://github.com/Onur160903/RestoreLab';

function readPage() {
  const query = new URL(location.href).searchParams;
  language = query.get('lang') ?? navigator.language.slice(0, 2);
  if (language !== 'de') language = 'en';
  choice = cases.includes(query.get('case')) ? query.get('case') : 'missing';
  run = runs.includes(query.get('run')) ? query.get('run') : 'stale';
  render();
}

function svg(path) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
}
const archive = svg('M3 4h18v5H3z M5 9v11h14V9 M10 13h4');
const file = svg('M5 2h9l5 5v15H5z M14 2v6h5 M9 13h6m-6 4h4');
const mark = {
  ok: svg('m5 12 5 5L19 7'), missing: svg('M5 12h14'),
  changed: svg('M12 5v9m0 4v1'), extra: svg('M12 5v14M5 12h14')
};

function element(tag, label, cls='') {
  const node = document.createElement(tag);
  node.textContent = label;
  node.className = cls;
  return node;
}

function fileRow(row, t) {
  const details = element('details', '', row.status);
  const summary = element('summary', '');
  const badge = element('span', t[row.status], 'badge');
  badge.insertAdjacentHTML('afterbegin', mark[row.status]);
  summary.innerHTML = file;
  summary.append(element('code', row.path), element('span', row.size === null ? '—' : row.size + ' B', 'size'), badge);
  summary.insertAdjacentHTML('beforeend', svg('m6 9 6 6 6-6'));
  details.append(summary);
  const box = element('div', '', 'hashes');
  for (const key of ['expected', 'actual']) {
    box.append(element('b', t[key] + ' · SHA-256'), element('code', row[key] ?? t.unavailable));
  }
  details.append(box);
  return details;
}

function renderService(t) {
  for (const button of $('runs').children) button.setAttribute('aria-pressed', button.dataset.run === run);
  if (!recovery) return;
  const {before, after, matched, files, ok} = recovery[run];
  const {ticks, percent} = lapScale(recovery);
  $('ticks').replaceChildren(...ticks.map(tick => {
    const line = element('span', '');
    line.append(element('b', tick + ' s'));
    return line;
  }));
  $('timing').className = run;
  $('ruler').style.setProperty('--start', percent(before) + '%');
  $('ruler').style.setProperty('--finish', percent(after ?? before) + '%');
  $('before').textContent = seconds(before, language);
  $('after').textContent = after === null ? '—' : seconds(after, language);
  $('delta').textContent = after === null ? t.unknown : (ok ? '±' : '+') + seconds(after - before, language);
  $('delta').className = ok ? 'same' : 'lost';
  const [outcome, reason] = t.outcomes[run];
  $('outcome').textContent = outcome;
  $('reason').textContent = reason;
  $('hash-check').textContent = matched + ' / ' + files;
  $('boot').textContent = after === null ? t.blocked : 'GET /race · 200';
  $('saved').textContent = after === null ? '—' : ok ? t.yes : t.no;
  $('saved').className = ok ? 'ok' : 'issue';
  $('boot').className = after === null ? 'issue' : '';
  $('recovery').hidden = false;
}

function render() {
  const t = words[language];
  const service = location.hash === '#service';
  document.documentElement.lang = language;
  $('page-title').textContent = service ? t.serviceTitle : t.title;
  $('subtitle').textContent = service ? t.serviceSub : t.sub;
  document.title = 'RestoreLab · ' + $('page-title').textContent;
  for (const node of document.querySelectorAll('[data-i]')) node.textContent = t[node.dataset.i];
  for (const lang of ['en','de']) $(lang).setAttribute('aria-pressed', lang === language);
  $('archive-panel').hidden = service;
  $('service-panel').hidden = !service;
  $(service ? 'service-tab' : 'files-tab').setAttribute('aria-current', 'page');
  $(service ? 'files-tab' : 'service-tab').removeAttribute('aria-current');
  $('steps').href = repo + (language === 'de' ? '/blob/main/README.de.md#neustart-des-renndienstes' : '#restart-the-race-service');
  $('guide').href = service ? $('steps').href : repo + (language === 'de' ? '/blob/main/README.de.md#eigene-zip-prüfen' : '#check-your-own-backup');
  $('guide').textContent = service ? t.instructions : t.guide;
  $('explain').textContent = service ? t.serviceExplain + (run === 'current' ? '' : ' ' + t.expectedFail) : t.explain;
  $('commands').textContent = clone + (service ? 'service --case ' + run : 'demo');
  if (service) {
    document.querySelector('footer span').textContent = t.serviceNote;
    renderService(t);
    return;
  }
  $('error').textContent = t.error;
  if (!data) return;
  const { rows, bytes, plan } = data[choice];
  for (const button of $('picker').children) button.setAttribute('aria-pressed', button.value === choice);
  const matching = rows.filter(row => row.status === 'ok').length;
  const status = rows.find(row => row.status !== 'ok')?.status ?? 'ok';
  const [title, hint] = {ok:['success','pass'], changed:['edit','laps'], missing:['lost','road']}[status];
  $('score').className = status;
  $('score').textContent = matching + ' / ' + rows.length;
  $('score').setAttribute('aria-label', t.matched(matching, rows.length));
  $('verdict').textContent = t[title];
  $('hint').textContent = t[hint];
  const original = data.clean.plan;
  $('art').innerHTML = drawTrack(plan, original);
  $('coordinates').textContent = t.grid + '. ' + plan.points.map(p => p.id + ' (' + p.x + ', ' + p.y + ')').join(' · ');
  $('road-count').textContent = plan.roads.length + '/' + original.roads.length + ' ' + t.roads;
  $('road-count').className = plan.roads.length ? '' : 'warning';
  $('map-key').textContent = plan.roads.length ? t.route : t.reference;
  $('surface').textContent = plan.roads.length ? t.gravel : '';
  $('lap-count').textContent = (plan.laps === original.laps ? '' : original.laps + ' → ') + plan.laps + ' ' + t.lapUnit;
  $('lap-count').className = plan.laps === original.laps ? '' : 'warning';
  const expanded = new Set(Array.from($('rows').querySelectorAll('details[open] summary code'), el => el.textContent));
  $('rows').replaceChildren(...rows.map(row => {
    const details = fileRow(row, t);
    details.open = expanded.has(row.path);
    return details;
  }));
  $('size').textContent = 'ZIP · ' + bytes + ' B';
  $('download').href = './samples/' + choice + '.zip';
  $('report').hidden = false;
}
function change(lang, sample, variant = run) {
  language = lang;
  choice = sample;
  run = variant;
  const url = new URL(location.href);
  url.searchParams.set('lang', language);
  if (location.hash === '#service') url.searchParams.set('run', run);
  else url.searchParams.set('case', choice);
  history.replaceState(null, '', url);
  render();
}
window.addEventListener('hashchange', readPage);
for (const button of $('runs').children) button.onclick = () => change(language, choice, button.dataset.run);
for (const lang of ['en','de']) $(lang).onclick = () => change(lang, choice);
$('open').onclick = () => { $('copy').textContent = words[language].copy; $('local').showModal(); };
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('commands').textContent);
    $('copy').textContent = words[language].copied;
  } catch {
    const r = document.createRange();
    r.selectNodeContents($('commands'));
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    $('copy').textContent = words[language].limited;
  }
};

async function load(path) {
  const response = await fetch('./samples/' + path);
  if (!response.ok) throw new Error('Sample missing');
  return response;
}
readPage();
load('service.json').then(response => response.json()).then(reports => {
  recovery = compareRuns(reports);
  if (location.hash === '#service') renderService(words[language]);
}).catch(() => {
  $('run-error').hidden = false;
});
try {
  const manifest = await (await load('manifest.json')).json();
  const reports = await Promise.all(cases.map(async id => {
    const bytes = new Uint8Array(await (await load(id + '.zip')).arrayBuffer());
    const rows = await inspect(bytes, manifest);
    // Never label unexpected inputs with a scripted explanation.
    const differences = rows.filter(row => row.status !== 'ok').map(row => row.status + ' ' + row.path);
    const known = {clean:'', missing:'missing world/roads.csv', changed:'changed config/server.ini'};
    if (rows.length !== 5 || differences.join(',') !== known[id]) throw new Error('Unexpected sample');
    const plan = trackPlan(bytes);
    if (plan.laps !== (id === 'changed' ? 8 : 3)) throw new Error('Unexpected lap count');
    return [id, {rows, bytes: bytes.length, plan}];
  }));
  data = Object.fromEntries(reports);
  for (const [i,id] of cases.entries()) {
    const button = element('button', 'Backup ' + 'ABC'[i]);
    button.insertAdjacentHTML('afterbegin', archive);
    button.value = id;
    button.onclick = () => change(language, id);
    $('picker').append(button);
  }
  if (location.hash !== '#service') render();
} catch {
  $('report').hidden = true;
  $('error').hidden = false;
}
