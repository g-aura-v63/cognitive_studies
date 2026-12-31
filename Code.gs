// Bound Google Apps Script. Enable the Google Sheets advanced service.
const MASTER = ['Timestamp', 'Email', 'Name', 'Age', 'Sex', 'Consent_Accepted', 'Recorded_RPM', 'Recorded_Time'];
const SUMMARY = ['Name', 'Age', 'Sex', 'Email', 'Recordings'];

function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty('SHEETS_SECRET')) throw Error('Set SHEETS_SECRET first');
  const first = book.getSheets()[0];
  if (!book.getSheetByName('All_Data') && !first.getLastRow() && first.getName() !== 'Recordings_Summary') {
    first.setName('All_Data');
  }
  for (const [name, headers] of [['All_Data', MASTER], ['Recordings_Summary', SUMMARY]]) {
    const sheet = book.getSheetByName(name) || book.insertSheet(name);
    if (!sheet.getLastRow()) sheet.appendRow(headers);
    checkHeaders(sheet, headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setColumnWidths(1, headers.length, 180);
    sheet.setColumnWidth(1, 235);
    sheet.setColumnWidth(headers.length, 230);
  }
  properties.setProperty('BOOK_ID', book.getId());
}

function checkHeaders(sheet, headers) {
  if (JSON.stringify(sheet.getRange(1, 1, 1, headers.length).getValues()[0]) !== JSON.stringify(headers)) {
    throw Error('Unexpected headers in ' + sheet.getName());
  }
}

function reply(ok) {
  return ContentService.createTextOutput(JSON.stringify({ok})).setMimeType(ContentService.MimeType.JSON);
}

// Explicit stringValue keeps participant input literal, including leading "=".
function append(sheet, values, note) {
  const cells = values.map(value => {
    const type = typeof value === 'number' ? 'numberValue' :
      typeof value === 'boolean' ? 'boolValue' : 'stringValue';
    return {userEnteredValue: {[type]: value}};
  });
  if (note) cells[0].note = note;
  return {appendCells: {sheetId: sheet.getSheetId(), rows: [{values: cells}], fields: 'userEnteredValue,note'}};
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const p = JSON.parse(e.postData.contents);
    const properties = PropertiesService.getScriptProperties();
    if (!p.secret || p.secret !== properties.getProperty('SHEETS_SECRET')) return reply(false);
    const recording = p.action === 'record';
    if ((!recording && p.action !== 'consent') || !p.uid || !p.email || !p.id || !p.timestamp ||
        (recording && (!Number.isFinite(p.rpm) || !Number.isFinite(p.seconds)))) return reply(false);

    lock.waitLock(15000);
    const book = SpreadsheetApp.openById(properties.getProperty('BOOK_ID'));
    const master = book.getSheetByName('All_Data');
    const summary = book.getSheetByName('Recordings_Summary');
    checkHeaders(master, MASTER);
    checkHeaders(summary, SUMMARY);
    const notes = master.getRange(1, 1, master.getLastRow(), 1).getNotes().flat();
    const key = (action, id) => JSON.stringify([p.uid, action, id]);
    const note = key(p.action, p.id);
    if (notes.includes(note)) return reply(true);
    if (recording && !notes.includes(key('consent', p.consentId))) return reply(false);

    const row = [p.timestamp, p.email, p.name, p.age, p.sex, true];
    if (recording) row.push(p.rpm, p.seconds);
    const requests = [append(master, row, note)];
    if (recording) {
      const text = p.rpm.toFixed(3) + ' RPM · ' + p.seconds.toFixed(3) + ' s';
      requests.push(append(summary, [p.name, p.age, p.sex, p.email, text]));
    }
    // One atomic write for both tabs and the retry key.
    Sheets.Spreadsheets.batchUpdate({requests}, book.getId());
    return reply(true);
  } catch (error) {
    return reply(false);
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
