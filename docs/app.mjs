import { inspect } from './engine.mjs';

const $ = id => document.getElementById(id);
const words = {
  en: {
    title: 'Which backup is intact?',
    sub: 'Compare three saves from a racing game. Your browser checks each ZIP against the original.',
    files: 'File check', expand: 'Select a file to compare checksums.', manifest: 'Original hashes',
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
    title: 'Welches Backup ist intakt?',
    sub: 'Vergleiche drei Spielstände eines Rennspiels. Dein Browser vergleicht jede ZIP-Datei mit dem Original.',
    files: 'Dateiprüfung', expand: 'Datei anklicken und Prüfsummen vergleichen.', manifest: 'Prüfsummen',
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
const query = new URL(location.href).searchParams;
let language = query.get('lang') ?? navigator.language.slice(0, 2);
if (language !== 'de') language = 'en';
let choice = cases.includes(query.get('case')) ? query.get('case') : 'missing';
let data;
function svg(path) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
}
const archive = svg('M3 4h18v5H3z M5 9v11h14V9 M10 13h4');
const file = svg('M5 2h9l5 5v15H5z M14 2v6h5 M9 13h6m-6 4h4');
const mark = {
  ok: svg('m5 12 5 5L19 7'), missing: svg('M5 12h14'),
  changed: svg('M12 5v9m0 4v1'), extra: svg('M12 5v14M5 12h14')
};

// One removable tray per manifest entry, ordered like the file list.
function rack(rows) {
  const tones = {ok:['#afaaff','#766bed','#5046cf','#dedaff','#a2ffdd'],
    changed:['#ffe5a0','#f4ac3a','#bc6716','#fff0c3','#613100']};
  const stack = rows.map(({ status }, i) => {
    const [top, face, side, border, led] = tones[status] ?? tones.ok;
    const tray = status === 'missing'
      ? '<path d="M0 0 87-37 174 0v12L87 50 0 12Z M0 0 87 38 174 0 M87 38v12" fill="#ffdad5" fill-opacity=".4" stroke="#cf4a38" stroke-width="2" stroke-dasharray="5 4"/>'
      : '<path d="M0 0 87-37 174 0 87 38Z" fill="'+top+'" stroke="'+border+'"/>' +
        '<path d="M0 0 87 38v13L0 13Z" fill="'+face+'"/><path d="M87 38 174 0v13L87 51Z" fill="'+side+'"/>' +
        '<circle cx="12" cy="12" r="2.5" fill="'+led+'"/><circle cx="21" cy="16" r="2" fill="'+led+'"/>' +
        '<path d="m44 25 32 14m29 0 56-24" stroke="white" opacity=".45" stroke-width="2"/>' +
        (i === 0 ? '<path d="m62 -5 25-11 25 11-25 11z M62 2l25 11 25-11 M62 9l25 11 25-11" fill="none" stroke="#5145cb" stroke-width="3"/>' : '');
    return '<g transform="translate(48 '+(46+i*27)+')">'+tray+'</g>';
  }).reverse().join('');
  return '<svg viewBox="0 0 270 226"><ellipse cx="135" cy="178" rx="86" ry="22" fill="#413198" opacity=".16" filter="url(#shadow)"/><defs><filter id="shadow" x="-40%" y="-100%" width="180%" height="300%"><feGaussianBlur stdDeviation="10"/></filter></defs>'+stack+'</svg>';
}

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
  summary.append(element('code', row.path), badge);
  summary.insertAdjacentHTML('beforeend', svg('m6 9 6 6 6-6'));
  details.append(summary);
  const box = element('div', '', 'hashes');
  for (const key of ['expected', 'actual']) {
    box.append(element('b', t[key] + ' · SHA-256'), element('code', row[key] ?? t.unavailable));
  }
  details.append(box);
  return details;
}

function render() {
  const t = words[language];
  document.documentElement.lang = language;
  document.title = 'RestoreLab · ' + t.title;
  for (const node of document.querySelectorAll('[data-i]')) node.textContent = t[node.dataset.i];
  for (const lang of ['en','de']) $(lang).setAttribute('aria-pressed', lang === language);
  $('error').textContent = t.error;
  if (!data) return;
  const { rows, bytes } = data[choice];
  for (const button of $('picker').children) button.setAttribute('aria-pressed', button.value === choice);
  const matching = rows.filter(row => row.status === 'ok').length;
  const status = rows.find(row => row.status !== 'ok')?.status ?? 'ok';
  const [title, hint] = {ok:['success','pass'], changed:['edit','laps'], missing:['lost','road']}[status];
  $('score').className = status;
  $('score').textContent = t.matched(matching, rows.length);
  $('verdict').textContent = t[title];
  $('hint').textContent = t[hint];
  $('art').innerHTML = rack(rows);
  $('rows').replaceChildren(...rows.map(row => fileRow(row, t)));
  $('size').textContent = 'ZIP · ' + bytes + ' B';
  $('download').href = './samples/' + choice + '.zip';
  $('report').hidden = false;
}
function change(lang, sample) {
  language = lang;
  choice = sample;
  const url = new URL(location.href);
  url.searchParams.set('lang', language);
  url.searchParams.set('case', choice);
  history.replaceState(null, '', url);
  render();
}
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
render();
try {
  const manifest = await (await load('manifest.json')).json();
  const reports = await Promise.all(cases.map(async id => {
    const bytes = new Uint8Array(await (await load(id + '.zip')).arrayBuffer());
    const rows = await inspect(bytes, manifest);
    // Never label unexpected inputs with a scripted explanation.
    const differences = rows.filter(row => row.status !== 'ok').map(row => row.status + ' ' + row.path);
    const known = {clean:'', missing:'missing world/roads.csv', changed:'changed config/server.ini'};
    if (rows.length !== 5 || differences.join(',') !== known[id]) throw new Error('Unexpected sample');
    return [id, {rows, bytes: bytes.length}];
  }));
  data = Object.fromEntries(reports);
  for (const [i,id] of cases.entries()) {
    const button = element('button', 'Backup ' + 'ABC'[i]);
    button.insertAdjacentHTML('afterbegin', archive);
    button.value = id;
    button.onclick = () => change(language, id);
    $('picker').append(button);
  }
  render();
} catch {
  $('report').hidden = true;
  $('error').hidden = false;
}
