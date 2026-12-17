/**
 * Baalvion Industries Private Limited - website status report (Google Apps Script).
 *
 * Paste into a Google Sheet: Extensions > Apps Script. Run setup() once and approve the prompts.
 * Tabs:
 *   Dashboard - management view, rebuilt on every check
 *   Sites     - register of websites; edit this to add/remove sites, set owners and notes
 *   History   - one row per check, kept 30 days, used for uptime figures
 * It emails the person who ran setup() when a site goes down, and when it is back.
 * No passwords or keys are used. Every figure comes from a real request to the site.
 */
const COMPANY = 'Baalvion Industries Private Limited';
const TZ = 'Asia/Kolkata';
const EVERY_MINUTES = 15;
const HISTORY_ROWS = 30 * 24 * (60 / EVERY_MINUTES);
const SITE_HEADER = ['Site', 'Domain', 'Group', 'Access', 'Owner', 'Notes'];
const HISTORY_HEADER = ['Checked at', 'Sites up', 'Sites checked', 'Average ms', 'Up', 'Not up'];

// [site, domain, group, access]. "Restricted" = only approved office addresses may open it.
const DEFAULT_SITES = [
  ['Baalvion', 'baalvion.com', 'Corporate', 'Public'],
  ['About', 'about.baalvion.com', 'Corporate', 'Public'],
  ['Investor Relations', 'ir.baalvion.com', 'Corporate', 'Public'],
  ['Careers and Jobs', 'jobs.baalvion.com', 'Corporate', 'Public'],
  ['Help', 'help.baalvion.com', 'Corporate', 'Public'],
  ['Sign-in', 'auth.baalvion.com', 'Platform', 'Public'],
  ['Admin Console', 'admin.baalvion.com', 'Platform', 'Public'],
  ['Dashboard', 'dashboard.baalvion.com', 'Platform', 'Public'],
  ['Media Admin', 'admin.media.baalvion.com', 'Platform', 'Restricted'],
  ['AI', 'ai.baalvion.com', 'Products', 'Public'],
  ['Research', 'research.baalvion.com', 'Products', 'Public'],
  ['Trade', 'trade.baalvion.com', 'Products', 'Public'],
  ['Media', 'media.baalvion.com', 'Products', 'Public'],
  ['Mining', 'mining.baalvion.com', 'Products', 'Public'],
  ['Signal', 'signal.baalvion.com', 'Products', 'Public'],
  ['Can We Marry', 'canwemarry.baalvion.com', 'Products', 'Public'],
  ['New AI Skills Team', 'newaiskillsteam.baalvion.com', 'Products', 'Public'],
  ['Baalvion Stack', 'baalvionstack.com', 'Products', 'Public'],
  ['Proxy', 'proxy.baalvionstack.com', 'Products', 'Public'],
  ['Market Underworld', 'marketunderworld.com', 'Brands', 'Public'],
  ['Market Underworld Community', 'community.marketunderworld.com', 'Brands', 'Public'],
  ['Law Elite Network', 'lawelitenetwork.com', 'Brands', 'Public'],
  ['Amarise Maison Avenue', 'amarisemaisonavenue.com', 'Brands', 'Public'],
  ['Control The Market', 'controlthemarket.com', 'Brands', 'Public'],
];

const C = {
  navy: '#0b1f3a', white: '#ffffff', grey: '#f4f6f9', line: '#d9dee7', muted: '#5f6b7a',
  green: '#e6f4ea', greenText: '#137333', amber: '#fef7e0', amberText: '#8a5300',
  red: '#fce8e6', redText: '#a50e0e', blue: '#e8f0fe', blueText: '#174ea6',
};
const STATUS_STYLE = {
  LIVE: [C.green, C.greenText],
  RESTRICTED: [C.blue, C.blueText],
  ISSUE: [C.amber, C.amberText],
  DOWN: [C.red, C.redText],
};

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Baalvion')
    .addItem('Check all sites now', 'checkAll')
    .addToUi();
}

function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkAll').timeBased().everyMinutes(EVERY_MINUTES).create();
  addMissingSites_();
  checkAll();
}

// New sites added to DEFAULT_SITES above are added to the Sites tab; your own edits are kept.
function addMissingSites_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Sites');
  if (!sh || sh.getRange(1, 1).getValue() !== SITE_HEADER[0]) return;
  const have = sh.getLastRow() > 1 ? sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0]).trim()) : [];
  const missing = DEFAULT_SITES.filter(s => have.indexOf(s[1]) < 0);
  if (missing.length) {
    sh.getRange(sh.getLastRow() + 1, 1, missing.length, SITE_HEADER.length).setValues(missing.map(s => s.concat(['', ''])));
  }
}

function checkAll() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // another check is already running
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    ss.setSpreadsheetTimeZone(TZ);
    const sites = readSites_(ss);
    if (!sites.length) return;
    const results = sites.map(checkSite_);
    const now = new Date();
    const history = writeHistory_(ss, results, now);
    writeDashboard_(ss, results, history, now);
    sendAlerts_(results, now);
    // Optional extra tabs, from a separate private script file if the sheet has one.
    if (typeof buildBusiness === 'function') buildBusiness();
  } finally {
    lock.releaseLock();
  }
}

function readSites_(ss) {
  let sh = ss.getSheetByName('Sites');
  // Keep the first version's tab (it may hold your edits) and start the new register.
  if (sh && sh.getRange(1, 1).getValue() !== SITE_HEADER[0]) {
    sh.setName('Sites (old)');
    sh = null;
  }
  if (!sh) {
    sh = ss.insertSheet('Sites');
    const rows = [SITE_HEADER].concat(DEFAULT_SITES.map(s => s.concat(['', ''])));
    sh.getRange(1, 1, rows.length, SITE_HEADER.length).setValues(rows)
      .setFontFamily('Arial').setVerticalAlignment('middle');
    styleHeader_(sh.getRange(1, 1, 1, SITE_HEADER.length));
    [230, 260, 110, 100, 160, 320].forEach((w, i) => sh.setColumnWidth(i + 1, w));
    sh.setFrozenRows(1);
  }
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, SITE_HEADER.length).getValues()
    .map(r => ({
      name: String(r[0]).trim(), domain: String(r[1]).trim(), group: String(r[2]).trim(),
      restricted: String(r[3]).trim().toLowerCase() === 'restricted',
      owner: String(r[4]).trim(),
    }))
    .filter(s => s.domain);
}

function checkSite_(site) {
  const started = Date.now();
  let code = '';
  let status = 'DOWN';
  try {
    const res = UrlFetchApp.fetch('https://' + site.domain + '/', {
      muteHttpExceptions: true, followRedirects: true,
    });
    code = res.getResponseCode();
    if (code < 400) status = 'LIVE';
    else if (code === 403 && site.restricted) status = 'RESTRICTED';
    else status = 'ISSUE';
  } catch (e) {
    // no DNS record, refused connection, TLS error or timeout
  }
  return Object.assign({}, site, {
    status: status,
    code: code === '' ? 'No answer' : code,
    ms: status === 'DOWN' ? '' : Date.now() - started,
    up: status === 'LIVE' || status === 'RESTRICTED',
  });
}

// Emails the sheet's owner when a site is down in two checks in a row, and again when it is back.
function sendAlerts_(results, now) {
  const store = PropertiesService.getScriptProperties();
  const before = JSON.parse(store.getProperty('failing') || '{}');
  const failing = {};
  const down = [];
  const back = [];
  results.forEach(r => {
    if (!r.up) {
      failing[r.domain] = (before[r.domain] || 0) + 1;
      if (failing[r.domain] === 2) down.push(r.domain + ' (' + r.code + ')');
    } else if (before[r.domain] >= 2) {
      back.push(r.domain);
    }
  });
  if (down.length || back.length) {
    const lines = [];
    if (down.length) lines.push('Not working:', ...down, '');
    if (back.length) lines.push('Working again:', ...back, '');
    lines.push('Checked ' + Utilities.formatDate(now, TZ, "d MMM yyyy, h:mm a 'IST'"));
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
      down.length ? 'Website down: ' + down.length : 'Website back: ' + back.length, lines.join('\n'));
  }
  // Saved after sending, so an alert that could not be sent is tried again.
  store.setProperty('failing', JSON.stringify(failing));
}

function average_(numbers) {
  return numbers.length ? Math.round(numbers.reduce((a, b) => a + b, 0) / numbers.length) : '';
}

function writeHistory_(ss, results, now) {
  let sh = ss.getSheetByName('History');
  if (!sh) {
    sh = ss.insertSheet('History');
    sh.getRange(1, 1, 1, HISTORY_HEADER.length).setValues([HISTORY_HEADER]);
    styleHeader_(sh.getRange(1, 1, 1, HISTORY_HEADER.length));
    [160, 90, 110, 100, 420, 320].forEach((w, i) => sh.setColumnWidth(i + 1, w));
    sh.setFrozenRows(1);
  }
  const up = results.filter(r => r.up);
  sh.appendRow([
    now, up.length, results.length,
    average_(results.filter(r => r.status === 'LIVE').map(r => r.ms)),
    up.map(r => r.domain).join(' '),
    results.filter(r => !r.up).map(r => r.domain).join(' '),
  ]);
  const extra = sh.getLastRow() - 1 - HISTORY_ROWS;
  if (extra > 0) sh.deleteRows(2, extra);
  return sh.getRange(2, 1, sh.getLastRow() - 1, HISTORY_HEADER.length).getValues();
}

// Share of checks in the last 7 days in which each domain was up.
function uptime_(history, now) {
  const since = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const seen = {};
  const total = { up: 0, all: 0, checks: 0, from: now };
  history.forEach(row => {
    const at = new Date(row[0]);
    if (at.getTime() < since) return;
    total.checks++;
    if (at < total.from) total.from = at;
    [[row[4], 1], [row[5], 0]].forEach(pair => {
      String(pair[0]).split(' ').filter(String).forEach(d => {
        seen[d] = seen[d] || { up: 0, all: 0 };
        seen[d].up += pair[1];
        seen[d].all++;
        total.up += pair[1];
        total.all++;
      });
    });
  });
  return { sites: seen, total: total };
}

function styleHeader_(range) {
  range.setBackground(C.navy).setFontColor(C.white).setFontWeight('bold')
    .setFontFamily('Arial').setVerticalAlignment('middle');
}

function writeDashboard_(ss, results, history, now) {
  let sh = ss.getSheetByName('Dashboard');
  if (!sh) sh = ss.insertSheet('Dashboard', 0);
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart();
  sh.clear();
  sh.setHiddenGridlines(true);
  sh.setTabColor(C.navy);
  [16, 230, 260, 110, 120, 90, 110, 110, 160].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  sh.getRange(1, 1, sh.getMaxRows(), 9).setFontFamily('Arial').setVerticalAlignment('middle');

  const when = Utilities.formatDate(now, TZ, "d MMM yyyy, h:mm a 'IST'");
  const uptime = uptime_(history, now);
  const up = results.filter(r => r.up).length;
  const attention = results.filter(r => !r.up);
  const avg = average_(results.filter(r => r.status === 'LIVE').map(r => r.ms));
  const pct = (a, b) => b ? Math.floor(1000 * a / b) / 10 + '%' : '-';

  const band = (row, text, size, bg, fg, height) => {
    sh.getRange(row, 2, 1, 8).merge().setValue(text).setFontSize(size)
      .setBackground(bg).setFontColor(fg).setFontWeight('bold');
    sh.setRowHeight(row, height);
  };
  band(1, COMPANY, 20, C.navy, C.white, 44);
  band(2, 'Website Status Report', 13, C.navy, C.white, 28);
  sh.getRange(3, 2, 1, 8).merge()
    .setValue('Last checked ' + when + '  |  Checked automatically every ' + EVERY_MINUTES + ' minutes')
    .setFontColor(C.muted).setFontSize(10);

  // Four headline cards, two columns each.
  const cards = [
    ['SITES OPERATIONAL', up + ' of ' + results.length, pct(up, results.length) + ' right now'],
    ['NEEDS ATTENTION', String(attention.length), attention.length ? 'See list below' : 'Nothing to action'],
    ['UPTIME, LAST 7 DAYS', pct(uptime.total.up, uptime.total.all),
      uptime.total.checks + ' checks since ' + Utilities.formatDate(uptime.total.from, TZ, 'd MMM')],
    ['AVERAGE RESPONSE', avg === '' ? '-' : avg + ' ms', 'Live pages, measured from Google'],
  ];
  cards.forEach((card, i) => {
    const col = 2 + i * 2;
    const bad = i === 1 && attention.length > 0;
    card.forEach((text, j) => {
      sh.getRange(5 + j, col, 1, 2).merge().setNumberFormat('@').setValue(text)
        .setHorizontalAlignment('center')
        .setBackground(bad ? C.red : C.grey)
        .setFontColor(j === 1 ? (bad ? C.redText : C.navy) : C.muted)
        .setFontSize(j === 1 ? 24 : 9)
        .setFontWeight(j === 2 ? 'normal' : 'bold');
    });
    sh.getRange(5, col, 3, 2).setBorder(true, true, true, true, false, false, C.line,
      SpreadsheetApp.BorderStyle.SOLID);
  });
  sh.setRowHeight(6, 46);

  const header = ['Site', 'Domain', 'Group', 'Status', 'HTTP', 'Response ms', 'Uptime 7d', 'Owner'];
  const toRow = r => {
    const u = uptime.sites[r.domain];
    return [r.name, r.domain, r.group, r.status, r.code, r.ms, u ? pct(u.up, u.all) : '-', r.owner];
  };
  let row = 9;
  const table = (title, list, emptyText) => {
    band(row++, title, 12, C.white, C.navy, 30);
    if (!list.length) {
      sh.getRange(row, 2, 1, 8).merge().setValue(emptyText)
        .setBackground(C.green).setFontColor(C.greenText);
      row += 2;
      return;
    }
    styleHeader_(sh.getRange(row, 2, 1, 8).setValues([header]));
    row++;
    sh.getRange(row, 2, list.length, 8).setNumberFormat('@').setValues(list.map(toRow))
      .setFontSize(10)
      .setBorder(true, true, true, true, false, true, C.line, SpreadsheetApp.BorderStyle.SOLID);
    list.forEach((r, i) => {
      const style = STATUS_STYLE[r.status];
      sh.getRange(row + i, 5).setBackground(style[0]).setFontColor(style[1])
        .setFontWeight('bold').setHorizontalAlignment('center');
    });
    row += list.length + 1;
  };

  table('Needs attention', attention, 'All sites are operational.');
  const order = ['Corporate', 'Platform', 'Products', 'Brands'];
  const rank = g => order.indexOf(g) < 0 ? order.length : order.indexOf(g);
  table('All websites', results.slice().sort((a, b) => rank(a.group) - rank(b.group)),
    'No websites listed.');

  sh.getRange(row, 2, 4, 1).setValues([
    ['LIVE: the home page answered normally.'],
    ['RESTRICTED: private site that correctly refused an outside visitor; its pages are not tested.'],
    ['ISSUE: the server answered with an error.   DOWN: no answer.'],
    ['This report tests home pages only. It does not test sign-in, payments or forms.'],
  ]).setFontColor(C.muted).setFontSize(9);
  sh.setFrozenRows(3);
}
