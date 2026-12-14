/**
 * Crave menu quiz – receives results from the quiz site, writes one row per quiz
 * and emails a summary.
 * Paste into the Google Sheet: Extensions › Apps Script, then Deploy › Manage deployments ›
 * edit (pencil) › Version: New version › Deploy (Execute as: Me, Who has access: Anyone).
 */
const SHEET_NAME = 'תוצאות';
const HEADERS = ['תאריך ושעה', 'שם', 'ציון', 'נכונות', 'עבר?', 'לא נענו בזמן', 'משך המבחן', 'שאלות שטעה בהן'];

// Who gets an email for every quiz. Leave empty ('') to send to the account that owns the script.
// Several addresses: separate with commas, e.g. 'a@gmail.com,b@gmail.com'
const NOTIFY_EMAIL = '';

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const sheet = getSheet_();
  const mins = Math.floor(data.durationSec / 60), secs = data.durationSec % 60;
  const duration = mins + ':' + (secs < 10 ? '0' : '') + secs;
  const name = String(data.name || '').slice(0, 100);
  sheet.appendRow([
    new Date(),
    name,
    data.score / 100,
    data.correct + ' / ' + data.total,
    data.passed ? 'עבר ✓' : 'לא עבר',
    data.timeouts,
    duration,
    (data.wrong || []).join('\n'),
  ]);
  sheet.getRange(sheet.getLastRow(), 3).setNumberFormat('0%');
  notify_(data, name, duration);
  return ContentService.createTextOutput('ok');
}

function notify_(data, name, duration) {
  const to = NOTIFY_EMAIL || Session.getEffectiveUser().getEmail();
  const verdict = data.passed ? 'עבר ✓' : 'לא עבר';
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const wrong = (data.wrong || []).map((w) => '<li>' + esc(w) + '</li>').join('');
  const html =
    '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6">' +
    '<h2 style="margin:0 0 8px">' + esc(name) + ' סיים/ה את מבחן התפריט</h2>' +
    '<p style="font-size:28px;font-weight:bold;margin:0">' + data.score + '% · ' + verdict + '</p>' +
    '<p style="margin:4px 0 12px">' + data.correct + ' נכונות מתוך ' + data.total +
    ' · לא נענו בזמן: ' + data.timeouts + ' · משך: ' + duration + '</p>' +
    (wrong ? '<p style="font-weight:bold;margin:0">שאלות שטעה/תה בהן:</p><ul style="margin:4px 0 12px">' + wrong + '</ul>'
           : '<p>בלי אף טעות!</p>') +
    '<p><a href="' + SpreadsheetApp.getActiveSpreadsheet().getUrl() + '">לגיליון התוצאות</a></p></div>';
  MailApp.sendEmail({
    to: to,
    subject: 'מבחן תפריט: ' + name + ' – ' + data.score + '% (' + verdict + ')',
    htmlBody: html,
    name: 'מבחן תפריט קרייב',
  });
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.setRightToLeft(true);
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    sheet.setColumnWidth(8, 420);
  }
  return sheet;
}

// Run this once from the editor (select it, click Run) to approve the email permission
// and get a sample email, before deploying the new version.
function testEmail() {
  notify_({ score: 84, correct: 21, total: 25, passed: true, timeouts: 1,
            wrong: ['m04: מה זה קונפי? (צלייה מהירה על גריל)'] }, 'בדיקה', '7:12');
}
