/**
 * Crave menu quiz – receives results from the quiz site and writes one row per quiz.
 * Paste into the Google Sheet: Extensions › Apps Script, then Deploy › New deployment › Web app
 * (Execute as: Me, Who has access: Anyone).
 */
const SHEET_NAME = 'תוצאות';
const HEADERS = ['תאריך ושעה', 'שם', 'ציון', 'נכונות', 'עבר?', 'לא נענו בזמן', 'משך המבחן', 'שאלות שטעה בהן'];

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const sheet = getSheet_();
  const mins = Math.floor(data.durationSec / 60), secs = data.durationSec % 60;
  sheet.appendRow([
    new Date(),
    String(data.name || '').slice(0, 100),
    data.score / 100,
    data.correct + ' / ' + data.total,
    data.passed ? 'עבר ✓' : 'לא עבר',
    data.timeouts,
    mins + ':' + (secs < 10 ? '0' : '') + secs,
    (data.wrong || []).join('\n'),
  ]);
  sheet.getRange(sheet.getLastRow(), 3).setNumberFormat('0%');
  return ContentService.createTextOutput('ok');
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
