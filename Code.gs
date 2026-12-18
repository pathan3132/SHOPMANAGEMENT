/**
 * Clothing Shop Accounts - Backend (Google Apps Script)
 * Open your Google Sheet -> Extensions -> Apps Script -> paste this code.
 * Then: Deploy -> New deployment -> Web app -> Execute as: Me, Who has access: Anyone.
 * (Demo version: no PIN)
 */

const HEADERS = {
  Sales:     ['ID', 'Date', 'Party', 'Item', 'Qty', 'Rate', 'Total', 'Received', 'Due'],
  Purchases: ['ID', 'Date', 'Party', 'Item', 'Qty', 'Rate', 'Total', 'Paid', 'Due'],
  Expenses:  ['ID', 'Date', 'Party', 'Details', 'Amount', 'Paid', 'Due'],
  Parties:   ['ID', 'Name', 'Phone']
};

// Column numbers used when money is received / paid later
const MONEY_COLS = {
  Sales:     { total: 7, paid: 8, due: 9 },
  Purchases: { total: 7, paid: 8, due: 9 },
  Expenses:  { total: 5, paid: 6, due: 7 }
};

function getSheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(HEADERS[name]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS[name].length).setFontWeight('bold');
  }
  return sh;
}

function readAll_(name) {
  const values = getSheet_(name).getDataRange().getValues();
  const head = values.shift();
  return values
    .filter(r => r[0] !== '')
    .map(r => {
      const o = {};
      head.forEach((h, i) => {
        const v = r[i];
        o[h] = v instanceof Date
          ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd')
          : v;
      });
      return o;
    });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function findRow_(sh, id) {
  if (sh.getLastRow() < 2) return -1;
  const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(r => String(r[0]));
  const i = ids.indexOf(String(id));
  return i < 1 ? -1 : i + 1;
}

// Unique ID (timestamp + random, so two quick saves never clash)
function newId_() {
  return String(Date.now()) + String(Math.floor(Math.random() * 1000)).padStart(3, '0');
}

function cleanDate_(v) {
  const s = String(v || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s)
    ? s
    : Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

// "2, 1, 3" -> [2, 1, 3]   (also works for a single number)
function toNums_(v) {
  return String(v == null ? '' : v).split(',').map(s => Number(s.trim()));
}

// Total is calculated HERE from qty x rate (never trust the browser's total)
function calcTotal_(d) {
  const q = toNums_(d.qtySummary != null ? d.qtySummary : d.qty);
  const r = toNums_(d.rateSummary != null ? d.rateSummary : d.rate);
  if (!q.length || q.length !== r.length) return NaN;
  let sum = 0;
  for (let i = 0; i < q.length; i++) {
    if (isNaN(q[i]) || isNaN(r[i]) || q[i] <= 0 || r[i] < 0) return NaN;
    sum += q[i] * r[i];
  }
  return Math.round(sum * 100) / 100;
}

// Adds the party automatically if it is new
function ensureParty_(name) {
  name = String(name || '').trim();
  if (!name) return;
  const exists = readAll_('Parties').some(p => String(p.Name).toLowerCase() === name.toLowerCase());
  if (!exists) getSheet_('Parties').appendRow([newId_(), name, '']);
}

// Sale / Purchase share the same logic (only the sheet and the "paid" field differ)
function addTrade_(sheetName, d, paidValue) {
  const total = calcTotal_(d);
  if (isNaN(total) || total <= 0) return json_({ ok: false, error: 'Check item quantity and rate' });
  const item = String(d.item || '').trim();
  if (!item) return json_({ ok: false, error: 'Enter item name' });

  const paid = Math.max(0, Math.min(Number(paidValue) || 0, total));
  const party = String(d.party || '').trim();
  if (total - paid > 0 && !party) {
    return json_({ ok: false, error: 'Party name is needed when money is due' });
  }
  ensureParty_(party);

  const qtyText = String(d.qtySummary != null ? d.qtySummary : d.qty);
  const rateText = String(d.rateSummary != null ? d.rateSummary : d.rate);
  const sh = getSheet_(sheetName);
  sh.appendRow([newId_(), cleanDate_(d.date), party, item, qtyText, rateText, total, paid, total - paid]);
  // keep "2, 1" style text as text (not turned into a date/number by Sheets)
  sh.getRange(sh.getLastRow(), 5, 1, 2).setNumberFormat('@').setValues([[qtyText, rateText]]);
  return null;
}

// Read all data
function doGet(e) {
  return json_({
    ok: true,
    sales: readAll_('Sales'),
    purchases: readAll_('Purchases'),
    expenses: readAll_('Expenses'),
    parties: readAll_('Parties')
  });
}

// Add / change data
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (err) {
    return json_({ ok: false, error: 'Server is busy, try again' });
  }
  try {
    const d = JSON.parse(e.postData.contents);

    if (d.action === 'addSale') {
      const bad = addTrade_('Sales', d, d.received);
      if (bad) return bad;

    } else if (d.action === 'addPurchase') {
      const bad = addTrade_('Purchases', d, d.paid);
      if (bad) return bad;

    } else if (d.action === 'addExpense') {
      const amount = Number(d.amount);
      if (!(amount > 0)) return json_({ ok: false, error: 'Enter the amount' });
      const details = String(d.details || '').trim();
      if (!details) return json_({ ok: false, error: 'Enter expense details' });
      const paid = Math.max(0, Math.min(Number(d.paid) || 0, amount));
      const party = String(d.party || '').trim();
      if (amount - paid > 0 && !party) {
        return json_({ ok: false, error: 'Party name is needed when money is due' });
      }
      ensureParty_(party);
      getSheet_('Expenses').appendRow([
        newId_(), cleanDate_(d.date), party, details, amount, paid, amount - paid
      ]);

    } else if (d.action === 'addParty') {
      const name = String(d.name || '').trim();
      if (!name) return json_({ ok: false, error: 'Enter party name' });
      if (readAll_('Parties').some(p => String(p.Name).toLowerCase() === name.toLowerCase())) {
        return json_({ ok: false, error: 'This party already exists' });
      }
      const sh = getSheet_('Parties');
      sh.appendRow([newId_(), name, '']);
      sh.getRange(sh.getLastRow(), 3).setNumberFormat('@').setValue(String(d.phone || ''));

    } else if (d.action === 'settle') {
      // Money received (Sales) or money paid (Purchases / Expenses) later
      const sheetName = ['Sales', 'Purchases', 'Expenses'].indexOf(d.sheet) >= 0 ? d.sheet : 'Sales';
      const amt = Number(d.amount);
      if (!(amt > 0)) return json_({ ok: false, error: 'Enter a valid amount' });
      const sh = getSheet_(sheetName);
      const c = MONEY_COLS[sheetName];
      const row = findRow_(sh, d.id);
      if (row < 0) return json_({ ok: false, error: 'Entry not found' });
      const total = Number(sh.getRange(row, c.total).getValue());
      const paid = Math.min(Number(sh.getRange(row, c.paid).getValue()) + amt, total);
      sh.getRange(row, c.paid, 1, 2).setValues([[paid, total - paid]]);

    } else if (d.action === 'delete') {
      const sheetName = ['Sales', 'Purchases', 'Expenses', 'Parties'].indexOf(d.sheet) >= 0 ? d.sheet : 'Sales';
      const sh = getSheet_(sheetName);
      const row = findRow_(sh, d.id);
      if (row < 0) return json_({ ok: false, error: 'Entry not found' });
      sh.deleteRow(row);

    } else {
      return json_({ ok: false, error: 'Unknown action' });
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
