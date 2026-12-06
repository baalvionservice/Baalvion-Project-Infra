/**
 * Baalvion live site monitor (Google Apps Script).
 * Paste into a Google Sheet: Extensions > Apps Script. Run setup() once, approve the prompts.
 * Edit the "Sites" column A to add/remove domains. No passwords or keys are used.
 */
const DOMAINS = [
  'baalvion.com', 'about.baalvion.com', 'admin.baalvion.com', 'ai.baalvion.com',
  'auth.baalvion.com', 'canwemarry.baalvion.com', 'dashboard.baalvion.com',
  'help.baalvion.com', 'ir.baalvion.com', 'jobs.baalvion.com', 'media.baalvion.com',
  'admin.media.baalvion.com', 'mining.baalvion.com', 'newaiskillsteam.baalvion.com',
  'research.baalvion.com', 'signal.baalvion.com', 'trade.baalvion.com',
  'proxy.baalvionstack.com', 'baalvionstack.com', 'marketunderworld.com',
  'community.marketunderworld.com', 'lawelitenetwork.com', 'amarisemaisonavenue.com',
];

function setup() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Sites') ||
             SpreadsheetApp.getActiveSpreadsheet().insertSheet('Sites');
  if (sh.getLastRow() === 0) {
    sh.appendRow(['Domain', 'Status', 'HTTP code', 'Response ms', 'Last checked']);
    DOMAINS.forEach(d => sh.appendRow([d]));
    sh.setFrozenRows(1);
  }
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkAll').timeBased().everyMinutes(15).create();
  checkAll();
}

function checkAll() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Sites');
  const n = sh.getLastRow() - 1;
  if (n < 1) return;
  const domains = sh.getRange(2, 1, n, 1).getValues().map(r => String(r[0]).trim());
  const rows = domains.map(d => {
    if (!d) return ['', '', '', ''];
    const t = Date.now();
    try {
      const res = UrlFetchApp.fetch('https://' + d + '/', {
        muteHttpExceptions: true, followRedirects: true,
      });
      const code = res.getResponseCode();
      return [code < 400 ? 'LIVE' : 'ISSUE', code, Date.now() - t, new Date()];
    } catch (e) {
      return ['DOWN', 'error', Date.now() - t, new Date()];
    }
  });
  sh.getRange(2, 2, n, 4).setValues(rows);
  // Summary cell: live count
  sh.getRange('H1').setValue('Live sites');
  sh.getRange('H2').setFormula('=COUNTIF(B2:B,"LIVE")&" of "&COUNTA(A2:A)');
}
