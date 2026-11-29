/**
 * ג׳אםוזיקה — Google Apps Script backend for RSVPs.
 *
 * Setup (once):
 *  1. Create a Google Sheet → Extensions → Apps Script → paste this file.
 *  2. Deploy → New deployment → type "Web app"
 *       Execute as: Me     Who has access: Anyone
 *  3. Copy the Web app URL (ends with /exec) into the site's admin panel
 *     (triple-tap the logo) or into googleSheetsWebhookUrl in js/config.js.
 *
 * doPost  — appends an RSVP row (called by the site with a text/plain JSON body).
 * doGet   — returns { ok, rows: [{ name, role, guests }] } for ?event=YYYY-MM-DD.
 *           Names are shown on the site's lineup (set SHOW_FULL_NAMES = false for first names only).
 *           The song title and a YouTube link are returned. Phones never leave the sheet.
 */
const SHEET_NAME = 'RSVP';
const HEADERS = ['timestamp', 'eventKey', 'event', 'name', 'role', 'guests', 'amount', 'phone', 'note', 'youtube'];
const ROLES = ['guitar', 'bass', 'drums', 'keys', 'vocals', 'winds', 'party'];
const MAX_ROWS_RETURNED = 500;
const SHOW_FULL_NAMES = true;

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
  } else if (sheet.getLastColumn() < HEADERS.length) {
    const header = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS.map(function (name, i) { return header[i] || name; })]);
  }
  // Keep eventKey and phone as plain text (otherwise Sheets turns them into a Date / drops the leading 0).
  sheet.getRange('B:B').setNumberFormat('@');
  sheet.getRange('H:H').setNumberFormat('@');
  return sheet;
}

/** Only a real YouTube link is stored or shown. Anything else becomes empty. */
function youtube_(value) {
  const text = String(value == null ? '' : value).trim().slice(0, 200);
  let match = text.match(/^https?:\/\/(?:www\.|m\.|music\.)?youtube\.com\/watch\?(?:[^#\s]*&)?v=([\w-]{6,20})/i);
  if (match) return 'https://www.youtube.com/watch?v=' + match[1];
  match = text.match(/^https?:\/\/youtu\.be\/([\w-]{6,20})/i);
  if (match) return 'https://youtu.be/' + match[1];
  match = text.match(/^https?:\/\/(?:www\.|m\.)?youtube\.com\/(shorts|embed|live)\/([\w-]{6,20})/i);
  if (match) return 'https://www.youtube.com/' + match[1].toLowerCase() + '/' + match[2];
  match = text.match(/^https?:\/\/(?:www\.)?youtube\.com\/playlist\?(?:[^#\s]*&)?list=([\w-]{10,80})/i);
  if (match) return 'https://www.youtube.com/playlist?list=' + match[1];
  return '';
}

/** eventKey cell → "YYYY-MM-DD" even if Sheets already coerced it into a Date. */
function keyOf_(cell) {
  return cell instanceof Date ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(cell);
}

const normName_ = (name) => String(name).replace(/^'/, '').trim().toLowerCase();

/** Trim, clip, and neutralise spreadsheet formula injection (=, +, -, @). */
function clean_(value, max) {
  const text = String(value == null ? '' : value).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max);
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function json_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const name = clean_(data.name, 40);
    const eventKey = clean_(data.eventKey, 10);
    if (name.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(eventKey)) {
      return json_({ ok: false, error: 'invalid' });
    }
    const role = ROLES.indexOf(data.role) >= 0 ? data.role : 'party';
    const guests = Math.min(4, Math.max(1, Math.round(Number(data.guests)) || 1));
    const row = [
      new Date(),
      eventKey,
      clean_(data.event, 120),
      name,
      role,
      guests,
      Math.max(0, Math.round(Number(data.amount)) || 0),
      clean_(data.phone, 16),
      clean_(data.note, 120),
      youtube_(data.youtube)
    ];
    const sheet = getSheet_();
    // Upsert: the same name re-submitting for the same event updates its row instead of duplicating.
    const values = sheet.getDataRange().getValues();
    const existing = values.findIndex((r, i) => i > 0 && keyOf_(r[1]) === eventKey && normName_(r[3]) === normName_(name));
    if (existing > 0) {
      sheet.getRange(existing + 1, 1, 1, row.length).setValues([row]);
    } else {
      sheet.appendRow(row);
    }
    return json_({ ok: true, updated: existing > 0 });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server' });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  const eventKey = String((e && e.parameter && e.parameter.event) || '').slice(0, 10);
  const values = getSheet_().getDataRange().getValues().slice(1);
  const rows = values
    .filter(function (r) { return !eventKey || keyOf_(r[1]) === eventKey; })
    .slice(-MAX_ROWS_RETURNED)
    .map(function (r) {
      return {
        name: SHOW_FULL_NAMES ? String(r[3]).replace(/^'/, '').trim() : String(r[3]).replace(/^'/, '').split(' ')[0],
        role: ROLES.indexOf(r[4]) >= 0 ? r[4] : 'party',
        guests: 1,
        song: String(r[8] || '').replace(/^'/, '').trim(),
        youtube: youtube_(r[9])
      };
    });
  return json_({ ok: true, rows: rows });
}
