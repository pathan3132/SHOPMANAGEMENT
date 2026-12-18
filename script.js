// ====== Put your Apps Script Web App URL here ======
const API_URL = 'https://script.google.com/macros/s/AKfycbx0ymz7VK-sjhNHXYHDDRFbNC9hMosQGfGBpSciAfhIpSv3COOA9hhi2GD-p-AIJuFy/exec';
const SHOP = 'My Clothing Shop';
const LOW = 3; 
// ===================================================

const QUEUEABLE = ['addSale', 'addPurchase', 'addExpense', 'editEntry', 'settle', 'settleParty', 'deletePayment', 'delete', 'addParty', 'updateParty'];
let DATA = { sales: [], purchases: [], expenses: [], parties: [], payments: [] };
let ALL = [], PAYS = [], PARTIES = [], PV = [], S = {}, HROWS = [], CLOSE = {};
let TYPE = 'Sales', PAY = 'full', OPEN = null, EDIT = null, DSEG = 'pending', Q = [], flushing = false;

const LABEL = { Sales: 'Sale', Purchases: 'Purchase', Expenses: 'Expense' };
const $ = id => document.getElementById(id);
const num = v => Number(v) || 0;
const r2 = n => Math.round(n * 100) / 100;
const rs = n => (n < 0 ? '-' : '') + '₹' + Math.abs(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => fmt(new Date());
const key = s => String(s || '').trim().toLowerCase();
const total = list => list.reduce((s, e) => s + e.total, 0);
const sumBy = (list, f) => list.reduce((s, e) => s + f(e), 0);
const isSale = e => e.kind === 'Sales';
const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const waNum = p => { const d = String(p || '').replace(/\D/g, ''); return d.length === 10 ? '91' + d : d; };

const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

function toast(msg) { 
  const t = $('toast'); 
  t.textContent = msg; 
  t.classList.add('show'); 
  setTimeout(() => t.classList.remove('show'), 2800); 
}

function saveQ() { store.set('q1', Q); updSync(); }
function updSync() {
  const syncEl = $('sync');
  if (syncEl) {
    syncEl.classList.toggle('hide', !Q.length);
    $('sync-n').textContent = Q.length + (Q.length === 1 ? ' entry is' : ' entries are') + ' waiting for internet';
  }
}

async function api(body) {
  let res;
  try {
    res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  } catch (e) {
    if (QUEUEABLE.includes(body.action)) { Q.push(body); saveQ(); return { queued: true }; }
    throw new Error('No internet. Please try again when online.');
  }
  let j;
  try { j = await res.json(); } catch (e) { throw new Error('Server problem. Please try again.'); }
  if (!j.ok) throw new Error(j.error || 'Something went wrong');
  return j;
}

async function flush() {
  if (flushing || !Q.length) return;
  flushing = true; let sent = 0;
  while (Q.length) {
    try {
      const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Q[0]) });
      const j = await res.json();
      if (!j.ok) toast(j.error || 'One entry could not be saved');
      Q.shift(); sent++; saveQ();
    } catch (e) { break; }
  }
  flushing = false; updSync();
  if (sent) { toast('Sent ' + sent + (sent === 1 ? ' entry' : ' entries')); await load(); }
  else if (Q.length) toast('Still no internet');
}

async function load() {
  try {
    const res = await fetch(API_URL);
    const j = await res.json();
    if (!j.ok) throw new Error(j.error);
    DATA = { sales: [], purchases: [], expenses: [], parties: [], payments: [], ...j };
    store.set('cache1', DATA);
    render();
    return true;
  } catch (e) { toast(navigator.onLine ? 'Could not load. Check API_URL.' : 'Offline. Showing last saved data.'); return false; }
}

function go(t) {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x.id === 't-' + t));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  if (t === 'due') { OPEN = null; renderDue(); }
  window.scrollTo(0, 0);
}

function setType(t) {
  TYPE = t;
  document.querySelectorAll('#seg-type button').forEach(b => b.classList.toggle('on', b.dataset.v === t));
  const exp = t === 'Expenses', sale = t === 'Sales';
  $('items-container').classList.toggle('hide', exp);
  $('expense-container').classList.toggle('hide', !exp);
  $('r-total').classList.toggle('hide', exp);
  $('x-party').textContent = exp ? 'Who will you pay (name)' : sale ? 'Customer name' : 'Supplier name';
  $('x-got').textContent = sale ? 'Money received so far (₹)' : 'Money paid so far (₹)';
  
  // Expense details input par datalist list="elist" set karna
  const expDetailsInput = document.querySelector('#expense-container input[name="details"]');
  if (expDetailsInput) {
    expDetailsInput.setAttribute('list', 'elist');
  }

  if (!exp && !$('rows-list').children.length) addItemRow();
  updateTotal();
}

function addItemRow(name = '', qty = 1, rate = '') {
  const div = document.createElement('div');
  div.className = 'item-row';
  const safeRate = (rate !== '' && rate != null && !isNaN(rate)) ? rate : '';
  div.innerHTML = `
    <div class="item-row-fields">
      <label>Item name<input type="text" class="i-name" list="ilist" value="${esc(name)}" placeholder="e.g. Shirt, Saree" autocomplete="off"></label>
      <label>Qty<input type="number" class="i-qty" min="0.01" step="any" value="${qty}" inputmode="decimal"></label>
      <label>Price (₹)<input type="number" class="i-rate" min="0" step="any" value="${safeRate}" inputmode="decimal" placeholder="Rate"></label>
      <button type="button" class="del-row-btn" onclick="this.closest('.item-row').remove(); updateTotal();">✕</button>
    </div>
    <small class="hint"></small>`;
  $('rows-list').appendChild(div);
  updateTotal();
}

function setPay(p) {
  PAY = p;
  document.querySelectorAll('#seg-pay button').forEach(b => b.classList.toggle('on', b.dataset.v === p));
  syncPayUI();
}

function syncPayUI() {
  const ed = !!EDIT;
  $('seg-pay').classList.toggle('hide', ed);
  $('udhaar-box').classList.toggle('hide', ed || PAY !== 'udhaar');
  $('edit-bar').classList.toggle('hide', !ed);
  $('seg-type').style.pointerEvents = ed ? 'none' : '';
  $('seg-type').style.opacity = ed ? .55 : 1;
}

function updateTotal() {
  if (TYPE === 'Expenses') return;
  let sum = 0;
  document.querySelectorAll('.item-row').forEach(row => {
    const q = num(row.querySelector('.i-qty').value), r = num(row.querySelector('.i-rate').value);
    sum += q * r;
    const nm = row.querySelector('.i-name').value.trim(), h = row.querySelector('.hint'), s = S[key(nm)];
    let txt = '', warn = false;
    if (nm) {
      if (!s) { txt = TYPE === 'Sales' ? 'No stock entry for this item yet' : 'New item'; warn = TYPE === 'Sales' && !EDIT; }
      else {
        const left = r2(s.in - s.out);
        txt = 'In stock: ' + left;
        if (TYPE === 'Sales' && !EDIT && q > left) { txt = 'Only ' + left + ' in stock'; warn = true; }
      }
    }
    if(h) { h.textContent = txt; h.className = 'hint' + (warn ? ' warn' : ''); }
  });
  $('f-total').textContent = rs(sum);
}

function resetForm() {
  const f = $('f');
  f.reset();
  EDIT = null;
  f.date.value = today();
  $('rows-list').innerHTML = '';
  setPay('full');
  if (TYPE !== 'Expenses') addItemRow();
  updateTotal();
}

function startEdit(kind, id) {
  const e = ALL.find(x => x.kind === kind && x.id === id);
  if (!e) return;
  const f = $('f');
  resetForm(); setType(kind); EDIT = e;
  $('rows-list').innerHTML = '';
  if (kind === 'Expenses') { f.details.value = e.title; f.amount.value = e.total; }
  else e.lines.forEach(l => addItemRow(l.name, l.qty, l.rate));
  f.party.value = e.party; f.date.value = e.date;
  syncPayUI(); updateTotal(); go('add');
}

function cancelEdit() { resetForm(); go('home'); }

async function save(e) {
  e.preventDefault();
  const f = e.target, o = Object.fromEntries(new FormData(f));
  const exp = TYPE === 'Expenses';
  let amount = 0, base;

  if (exp) {
    amount = num(o.amount);
    if (!String(o.details || '').trim()) return toast('Enter what the expense was for');
    if (amount <= 0) return toast('Enter the amount');
    base = { details: o.details.trim(), amount };
  } else {
    const items = [], qtys = [], rates = [];
    document.querySelectorAll('.item-row').forEach(row => {
      const name = row.querySelector('.i-name').value.replace(/,/g, ' ').trim();
      const q = num(row.querySelector('.i-qty').value), r = num(row.querySelector('.i-rate').value);
      if (name && q > 0 && r >= 0) { items.push(name); qtys.push(q); rates.push(r); amount += q * r; }
    });
    if (!items.length || amount <= 0) return toast('Add at least one item with price');
    base = { item: items.join(', '), qtySummary: qtys.join(', '), rateSummary: rates.join(', ') };
  }

  const party = String(o.party || '').trim();
  const got = EDIT ? 0 : (PAY === 'udhaar' ? num(o.got) : amount);
  const due = EDIT ? amount - EDIT.paid : amount - got;
  if (due > 0 && !party) return toast('Enter party name (money is pending)');

  let body;
  if (EDIT) body = { action: 'editEntry', sheet: TYPE, id: EDIT.id, ...base, party, date: o.date };
  else {
    body = { action: { Sales: 'addSale', Purchases: 'addPurchase', Expenses: 'addExpense' }[TYPE], id: uid(), ...base, party, date: o.date };
    if (TYPE === 'Sales') body.received = got; else body.paid = got;
  }

  const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
  try {
    const was = EDIT;
    const r = await api(body);
    toast(r.queued ? 'Saved on phone. It will be sent when internet is back.' : was ? 'Entry updated' : LABEL[TYPE] + ' saved');
    resetForm();
    if (!r.queued) await load();
    go('home');
  } catch (err) { toast(err.message); }
  finally { btn.disabled = false; }
}

async function settle(kind, id, due) {
  const v = Number(prompt((kind === 'Sales' ? 'How much money did you receive?' : 'How much money did you pay?') + ' (Pending: ' + rs(due) + ')', due));
  if (!(v > 0)) return;
  try { 
    const r = await api({ action: 'settle', sheet: kind, id, amount: Math.min(v, due), date: today(), pid: uid() }); 
    toast(r.queued ? 'Saved on phone' : 'Saved'); 
    if (!r.queued) load(); 
  } catch (e) { toast(e.message); }
}

async function del(kind, id) {
  if (!confirm('Delete this entry?')) return;
  try { await api({ action: 'delete', sheet: kind, id }); toast('Deleted'); load(); } catch (e) { toast(e.message); }
}

async function undoPay(id) {
  if (!confirm('Remove this payment? The money will become pending again.')) return;
  try { await api({ action: 'deletePayment', id }); toast('Payment removed'); load(); } catch (e) { toast(e.message); }
}

function linesOf(x, kind) {
  if (kind === 'Expenses') return [];
  const n = String(x.Item || '').split(', '), q = String(x.Qty ?? '').split(','), r = String(x.Rate ?? '').split(',');
  if (n.length !== q.length || n.length !== r.length) return [{ name: String(x.Item || '').trim(), qty: num(x.Qty), rate: num(x.Rate) }];
  return n.map((a, i) => ({ name: a.trim(), qty: num(q[i]), rate: num(r[i]) }));
}

function build() {
  const mk = (kind, list) => list.map(x => {
    const ex = kind === 'Expenses';
    return {
      kind, id: String(x.ID), date: String(x.Date), party: String(x.Party || '').trim(),
      title: ex ? String(x.Details) : String(x.Item), lines: linesOf(x, kind),
      total: num(ex ? x.Amount : x.Total), paid: num(kind === 'Sales' ? x.Received : x.Paid), due: num(x.Due)
    };
  });
  ALL = [...mk('Sales', DATA.sales), ...mk('Purchases', DATA.purchases), ...mk('Expenses', DATA.expenses)]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  PAYS = (DATA.payments || []).map(p => ({ id: String(p.ID), date: String(p.Date), sheet: String(p.Sheet), party: String(p.Party || ''), amount: num(p.Amount), note: String(p.Note || '') }));

  S = {};
  const g = n => S[key(n)] || (S[key(n)] = { name: n, in: 0, out: 0, buyAmt: 0, sellAmt: 0, lastBuy: 0, lastSell: 0 });
  ALL.slice().reverse().forEach(e => e.lines.forEach(l => {
    if (!l.name) return;
    const s = g(l.name);
    if (e.kind === 'Purchases') { s.in += l.qty; s.buyAmt += l.qty * l.rate; s.lastBuy = l.rate; }
    else if (e.kind === 'Sales') { s.out += l.qty; s.sellAmt += l.qty * l.rate; s.lastSell = l.rate; }
  }));
}

function profitOf(list) {
  let cost = 0, missing = false;
  list.filter(isSale).forEach(e => e.lines.forEach(l => {
    const s = S[key(l.name)], avg = s && s.in ? s.buyAmt / s.in : 0;
    if (!avg) missing = true;
    cost += l.qty * avg;
  }));
  const sales = total(list.filter(isSale)), exp = total(list.filter(e => e.kind === 'Expenses'));
  cost = Math.round(cost);
  return { sales, cost, exp, missing, profit: sales - cost - exp };
}

function row(e) {
  const sale = isSale(e);
  const det = e.lines.map(l => esc(l.name) + ' ×' + l.qty + ' @ ₹' + l.rate).join(' · ');
  
  // Yeh check karega ki agar koi udhaar/pending ya partial payment hai, toh Total aur Paid bhi dikhaye
  let moneyDetails = `<b class="${sale ? 'g' : 'r'}">${rs(e.total)}</b>`;
  if (e.due > 0 && e.paid > 0) {
    moneyDetails += `<br><small style="color:var(--muted)">Total ${rs(e.total)} · Paid ${rs(e.paid)}</small>`;
  }

  return `<div class="item"><div class="l"><b>${esc(e.title)}</b><small>${LABEL[e.kind]} · ${esc(e.date)}${e.party ? ' · ' + esc(e.party) : ''}</small>${det ? `<small>${det}</small>` : ''}</div>
    <div class="rt">${moneyDetails}
    ${e.due > 0 ? `<br><small class="r">${sale ? 'To receive' : 'To pay'} ${rs(e.due)}</small><br><button class="mini pay" onclick="settle('${e.kind}','${e.id}',${e.due})">${sale ? 'Received' : 'Paid'}</button> ` : '<br>'}
    <button class="mini" onclick="startEdit('${e.kind}','${e.id}')">Edit</button>
    ${sale ? `<button class="mini" onclick="bill('${e.id}')">Bill</button>` : ''}
    <button class="mini del" onclick="del('${e.kind}','${e.id}')">Delete</button></div></div>`;
}

function partyList() {
  const m = {};
  const add = name => { const k = key(name); return k ? (m[k] || (m[k] = { key: k, name: String(name).trim(), phone: '', recv: 0, pay: 0 })) : null; };
  (DATA.parties || []).forEach(p => { const o = add(p.Name); if (o) o.phone = String(p.Phone || '').trim(); });
  ALL.forEach(e => { const o = add(e.party); if (!o) return; if (isSale(e)) o.recv += e.due; else o.pay += e.due; });
  PARTIES = Object.values(m).sort((a, b) => Math.max(b.recv, b.pay) - Math.max(a.recv, a.pay) || a.name.localeCompare(b.name));
}

// Add this near your global variables or at the top of script.js
let CURRENT_MONTH = '';

// Inside your render() function or initial setup, make sure to set the month input default:
function render() {
  build(); partyList();
  
  // 1. Parties suggestion list
  $('plist').innerHTML = PARTIES.map(p => `<option value="${esc(p.name)}">`).join('');
  
  // 2. Items suggestion list (from stock / previous entries)
  const itemNames = [...new Set(Object.values(S).map(s => s.name))];
  $('ilist').innerHTML = itemNames.map(i => `<option value="${esc(i)}">`).join('');

  // 3. Expenses details suggestion list (from previous expenses)
  const expenseDetails = [...new Set((DATA.expenses || []).map(e => String(e.Details || '').trim()).filter(Boolean))];
  $('elist').innerHTML = expenseDetails.map(d => `<option value="${esc(d)}">`).join('');

  if (!$('sel-month').value) {
    $('sel-month').value = today().slice(0, 7);
  }

  renderHome(); renderDue(); renderStock(); renderHistory(); updateTotal();
}

function renderHome() {
  const t = today();
  const mInput = $('sel-month');
  const m = mInput && mInput.value ? mInput.value : t.slice(0, 7);

  // Update labels dynamically based on selected month vs current month
  const isCurrentMonth = (m === t.slice(0, 7));
  $('lbl-m-sales').textContent = isCurrentMonth ? "This month's sales" : `Sales (${m})`;
  $('lbl-m-exp').textContent = isCurrentMonth ? "This month's expenses" : `Expenses (${m})`;

  const monthEntries = ALL.filter(e => e.date.startsWith(m));
  const todays = ALL.filter(e => e.date === t);

  // Sales and Expenses for the SELECTED MONTH
  $('s-sales').textContent = rs(total(monthEntries.filter(isSale)));
  $('s-exp').textContent = rs(total(monthEntries.filter(e => e.kind === 'Expenses')));

  // Overall Udhaar (Ye hamesha overall pending rehta hai, jo ki dukan ka total hisaab hota hai)
  $('s-recv').textContent = rs(sumBy(ALL.filter(isSale), e => e.due));
  $('s-pay').textContent = rs(sumBy(ALL.filter(e => !isSale(e)), e => e.due));

  // Profit for the SELECTED MONTH
  const p = profitOf(monthEntries);
  $('s-profit').textContent = rs(p.profit);
  $('s-note').textContent = `Sales ${rs(p.sales)} − Cost of items sold ${rs(p.cost)} − Expenses ${rs(p.exp)}` + (p.missing ? '. Some sold items have no purchase entry, so their cost is counted as ₹0.' : '');
  
  // Today's list remains focused on actual today for quick reference
  $('l-today').innerHTML = todays.length ? todays.map(row).join('') : '<div class="empty">Nothing added today</div>';
  renderClosing();
}

function renderClosing() {
  if (!$('c-date').value) $('c-date').value = today();
  const d = $('c-date').value;
  const sales = ALL.filter(e => isSale(e) && e.date === d);
  const inn = sumBy(PAYS.filter(p => p.date === d && p.sheet === 'Sales'), p => p.amount);
  const out = sumBy(PAYS.filter(p => p.date === d && p.sheet !== 'Sales'), p => p.amount);
  CLOSE = { d, sales: total(sales), inn, out, hand: inn - out, credit: sumBy(sales, e => e.due) };
  $('c-body').innerHTML = `
    <div class="crow"><span>Sales</span><b>${rs(CLOSE.sales)}</b></div>
    <div class="crow"><span>Money received</span><b class="g">${rs(inn)}</b></div>
    <div class="crow"><span>Money paid (purchases and expenses)</span><b class="r">${rs(out)}</b></div>
    <div class="crow"><span>Still to receive from these sales</span><b>${rs(CLOSE.credit)}</b></div>
    <div class="crow total"><span>Cash in hand for the day</span><b class="${CLOSE.hand >= 0 ? 'g' : 'r'}">${rs(CLOSE.hand)}</b></div>`;
}

function shareClose() {
  const c = CLOSE;
  const t = `*${SHOP}*\nDay closing - ${c.d}\nSales: ${rs(c.sales)}\nMoney received: ${rs(c.inn)}\nMoney paid: ${rs(c.out)}\nCash in hand for the day: ${rs(c.hand)}`;
  window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank');
}

function setDseg(v) {
  DSEG = v;
  $('dseg-pending').classList.toggle('on', v === 'pending');
  $('dseg-all').classList.toggle('on', v === 'all');
  renderDue();
}

function renderDue() {
  const p = OPEN && PARTIES.find(x => x.key === OPEN);
  if (OPEN && !p) OPEN = null;
  $('due-top').classList.toggle('hide', !!p);
  $('due-list').classList.toggle('hide', !!p);
  $('due-detail').classList.toggle('hide', !p);

  if (!p) {
    const q = key($('d-q').value);
    PV = PARTIES.filter(x => (DSEG === 'all' || x.recv > 0 || x.pay > 0) && x.name.toLowerCase().includes(q));
    $('due-list').innerHTML = PV.length ? PV.map((x, i) =>
      `<div class="item click" onclick="openParty(${i})"><div class="l"><b>${esc(x.name)}</b>${x.phone ? `<small>${esc(x.phone)}</small>` : ''}</div>
       <div class="rt">${x.recv > 0 ? `<b class="g">You get ${rs(x.recv)}</b>` : ''}${x.recv > 0 && x.pay > 0 ? '<br>' : ''}${x.pay > 0 ? `<b class="r">You give ${rs(x.pay)}</b>` : ''}${!x.recv && !x.pay ? '<small>Nothing pending</small>' : ''}</div></div>`
    ).join('') : `<div class="empty">${DSEG === 'pending' ? 'No pending money. All clear!' : 'No parties found'}</div>`;
    return;
  }
  const pending = ALL.filter(e => key(e.party) === p.key && e.due > 0);
  const pays = PAYS.filter(x => key(x.party) === p.key).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const net = p.recv - p.pay;
  $('due-detail').innerHTML = `<button class="back" onclick="OPEN=null;renderDue()">← All parties</button>
    <div class="box"><b style="font-size:20px">${esc(p.name)}</b>
      <div>${p.phone ? esc(p.phone) : '<span style="color:var(--muted)">No phone number</span>'}</div>
      <div class="total ${net >= 0 ? 'g' : 'r'}">${net === 0 ? 'Nothing pending' : (net > 0 ? 'You get ' : 'You give ') + rs(Math.abs(net))}</div>
      <div class="btnrow">
        ${p.recv > 0 ? `<button class="btn" onclick="partyPay('in')">Got money</button>` : ''}
        ${p.pay > 0 ? `<button class="btn" onclick="partyPay('out')">Paid money</button>` : ''}
      </div>
      <div class="btnrow">
        ${p.recv > 0 ? `<button class="btn wa" onclick="remind()">Remind on WhatsApp</button>` : ''}
        ${p.phone ? `<a class="btn alt" style="text-align:center;text-decoration:none" href="tel:${esc(p.phone)}">Call</a>` : ''}
        <button class="btn alt" onclick="editPhone()">${p.phone ? 'Change' : 'Add'} phone</button>
      </div>
    </div>
    <h2>Pending entries</h2>
    ${pending.length ? pending.map(row).join('') : '<div class="empty">Nothing pending</div>'}
    <h2>Payment history</h2>
    ${pays.length ? pays.map(x => `<div class="item"><div class="l"><b>${x.sheet === 'Sales' ? 'Received' : 'Paid'} ${rs(x.amount)}</b><small>${esc(x.date)}${x.note ? ' · ' + esc(x.note) : ''}</small></div><button class="mini del" onclick="undoPay('${x.id}')">Undo</button></div>`).join('') : '<div class="empty">No payments yet</div>'}`;
}

function openParty(i) { OPEN = PV[i] ? PV[i].key : null; renderDue(); window.scrollTo(0, 0); }
const curParty = () => PARTIES.find(x => x.key === OPEN);

async function partyPay(dir) {
  const p = curParty(); if (!p) return;
  const max = dir === 'in' ? p.recv : p.pay;
  const v = Number(prompt((dir === 'in' ? 'How much money did you get from ' : 'How much money did you pay to ') + p.name + '? (Pending: ' + rs(max) + ')', max));
  if (!(v > 0)) return;
  try {
    const r = await api({ action: 'settleParty', party: p.name, direction: dir, amount: Math.min(v, max), date: today(), pid: uid() });
    toast(r.queued ? 'Saved on phone' : 'Saved'); if (!r.queued) load();
  } catch (e) { toast(e.message); }
}

function remind() {
  const p = curParty(); if (!p) return;
  if (!p.phone) { toast('Add the phone number first'); return editPhone(); }
  const t = `Hello ${p.name}, this is a friendly reminder from ${SHOP}. Your pending amount is ${rs(p.recv)}. Please pay when you can. Thank you!`;
  window.open('https://wa.me/' + waNum(p.phone) + '?text=' + encodeURIComponent(t), '_blank');
}

async function editPhone() {
  const p = curParty(); if (!p) return;
  const v = prompt('Phone number for ' + p.name, p.phone);
  if (v === null) return;
  try { await api({ action: 'updateParty', name: p.name, phone: v.trim() }); toast('Saved'); load(); } catch (e) { toast(e.message); }
}

async function addParty() {
  const name = (prompt('Party name') || '').trim(); if (!name) return;
  const phone = (prompt('Phone number (optional)') || '').trim();
  try { await api({ action: 'addParty', name, phone }); toast('Party added'); load(); } catch (e) { toast(e.message); }
}

function renderStock() {
  const q = key($('st-q').value);
  const all = Object.values(S).map(s => ({ ...s, left: r2(s.in - s.out), avg: s.in ? s.buyAmt / s.in : 0 }));
  const val = all.reduce((t, s) => t + (s.left > 0 ? s.left * s.avg : 0), 0);
  $('st-sum').innerHTML = `<div><small>Items</small><b>${all.length}</b></div><div><small>Stock value (cost)</small><b>${rs(Math.round(val))}</b></div><div><small>Low stock</small><b class="${all.some(s => s.left <= LOW) ? 'r' : ''}">${all.filter(s => s.left <= LOW).length}</b></div>`;
  const items = all.filter(s => s.name.toLowerCase().includes(q))
    .sort((a, b) => (a.left <= LOW ? 0 : 1) - (b.left <= LOW ? 0 : 1) || a.name.localeCompare(b.name));
  $('l-stock').innerHTML = items.length ? items.map(s => `<div class="item"><div class="l"><b>${esc(s.name)}</b>${s.left < 0 ? '<span class="badge">Check entries</span>' : s.left <= LOW ? '<span class="badge">Low</span>' : ''}
      <small>Bought ${r2(s.in)} · Sold ${r2(s.out)}</small><small>Buy ${s.avg ? '₹' + Math.round(s.avg) : '-'} · Last sale ${s.lastSell ? '₹' + s.lastSell : '-'}</small></div>
      <div class="rt"><b style="font-size:22px" class="${s.left <= LOW ? 'r' : ''}">${s.left}</b><br><small style="color:var(--muted)">in stock</small></div></div>`).join('')
    : '<div class="empty">No items yet. Items appear here when you add a Purchase or a Sale.</div>';
}

function renderHistory() {
  const kind = $('h-kind').value, per = $('h-per').value, q = key($('h-q').value), n = new Date();
  let from = '', to = '9999';
  if (per === 'today') from = to = today();
  if (per === 'month') from = fmt(new Date(n.getFullYear(), n.getMonth(), 1));
  if (per === 'last') { from = fmt(new Date(n.getFullYear(), n.getMonth() - 1, 1)); to = fmt(new Date(n.getFullYear(), n.getMonth(), 0)); }
  const hit = e => !q || (e.title + ' ' + e.party + ' ' + e.lines.map(l => l.name).join(' ')).toLowerCase().includes(q);
  HROWS = ALL.filter(e => (kind === 'all' || e.kind === kind) && e.date >= from && e.date <= to && hit(e));
  $('h-sum').innerHTML = ['Sales', 'Purchases', 'Expenses'].map(k => `<div><small>${k}</small><b class="${k === 'Sales' ? 'g' : 'r'}">${rs(total(HROWS.filter(e => e.kind === k)))}</b></div>`).join('');
  $('l-hist').innerHTML = HROWS.length ? HROWS.map(row).join('') : '<div class="empty">Nothing found</div>';
}

function exportCsv() {
  if (!HROWS.length) return toast('Nothing to download');
  const c = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const lines = [['Date', 'Type', 'Party', 'Item / Details', 'Qty', 'Rate', 'Total', 'Paid', 'Pending']];
  HROWS.forEach(e => lines.push([e.date, LABEL[e.kind], e.party, e.title, e.lines.map(l => l.qty).join(' / '), e.lines.map(l => l.rate).join(' / '), e.total, e.paid, e.due]));
  const blob = new Blob(['\ufeff' + lines.map(r => r.map(c).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'shop-accounts-' + today() + '.csv';
  document.body.appendChild(a); a.click(); a.remove();
}

function bill(id) {
  const e = ALL.find(x => x.id === id && isSale(x)); if (!e) return;
  const p = PARTIES.find(x => x.key === key(e.party));
  const rows = e.lines.map(l => `<tr><td>${esc(l.name)}</td><td>${l.qty}</td><td>₹${l.rate}</td><td>₹${r2(l.qty * l.rate)}</td></tr>`).join('');
  const txt = `*${SHOP}*\nBill - ${e.date}\n` + (e.party ? `Customer: ${e.party}\n` : '') +
    e.lines.map(l => `${l.name}  ${l.qty} x ${l.rate} = ${r2(l.qty * l.rate)}`).join('\n') +
    `\nTotal: ${rs(e.total)}\nPaid: ${rs(e.paid)}` + (e.due > 0 ? `\nPending: ${rs(e.due)}` : '') + '\nThank you!';
  const wa = 'https://wa.me/' + (p ? waNum(p.phone) : '') + '?text=' + encodeURIComponent(txt);
  const w = window.open('', '_blank');
  if (!w) return toast('Please allow pop-ups to see the bill');
  w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bill</title>
<style>body{font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:20px;color:#1B2430}h1{font-size:22px;margin:0}table{width:100%;border-collapse:collapse;margin:14px 0}th,td{text-align:left;padding:7px 4px;border-bottom:1px solid #ddd}td:nth-child(n+2),th:nth-child(n+2){text-align:right}.t{display:flex;justify-content:space-between;padding:3px 0}.b{font-weight:700;font-size:18px}.no-print{margin-top:20px;display:flex;gap:10px}.no-print a,.no-print button{flex:1;padding:12px;border-radius:8px;border:0;background:#2B4C7E;color:#fff;font-size:16px;text-align:center;text-decoration:none;cursor:pointer}.no-print a{background:#1FA855}@media print{.no-print{display:none}}</style></head><body>
<h1>${esc(SHOP)}</h1><div>Bill · ${esc(e.date)}</div>${e.party ? `<div>Customer: ${esc(e.party)}</div>` : ''}
<table><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr>${rows}</table>
<div class="t b"><span>Total</span><span>${rs(e.total)}</span></div><div class="t"><span>Paid</span><span>${rs(e.paid)}</span></div>${e.due > 0 ? `<div class="t"><span>Pending</span><span>${rs(e.due)}</span></div>` : ''}
<p style="margin-top:16px">Thank you!</p>
<div class="no-print"><button onclick="window.print()">Print / Save PDF</button><a href="${wa}" target="_blank">Send on WhatsApp</a></div></body></html>`);
  w.document.close();
}

document.addEventListener('input', e => {
  if ($('f').contains(e.target) && ['i-qty', 'i-rate', 'i-name'].some(c => e.target.classList.contains(c))) updateTotal();
});

document.addEventListener('change', e => {
  if (!e.target.classList.contains('i-name') || TYPE === 'Expenses') return;
  const s = S[key(e.target.value)], rate = e.target.closest('.item-row').querySelector('.i-rate');
  if (s && !rate.value) { const v = TYPE === 'Sales' ? (s.lastSell || (s.in ? Math.round(s.buyAmt / s.in) : 0)) : s.lastBuy; if (v) rate.value = v; }
  updateTotal();
});

window.addEventListener('online', flush);

// Start
setType('Sales');
resetForm();
Q = store.get('q1', []);
DATA = { ...DATA, ...store.get('cache1', {}) };
render();
updSync();
(async () => { await flush(); await load(); })();

// --- STATS CARD CLICK DETAIL FUNCTIONS ---

function openDetail(type) {
  const t = today();
  const mInput = $('sel-month');
  const m = mInput && mInput.value ? mInput.value : t.slice(0, 7);
  
  const monthEntries = ALL.filter(e => e.date.startsWith(m));
  let title = '';
  let contentHtml = '';

  if (type === 'sales') {
    title = `Sales Details (${m})`;
    const list = monthEntries.filter(isSale);
    contentHtml = list.length ? list.map(row).join('') : '<div class="empty">No sales found for this month</div>';
  } 
  else if (type === 'expenses') {
    title = `Expense Details (${m})`;
    const list = monthEntries.filter(e => e.kind === 'Expenses');
    contentHtml = list.length ? list.map(row).join('') : '<div class="empty">No expenses found for this month</div>';
  } 
  else if (type === 'recv') {
    title = `Pending To Receive (Overall Due)`;
    const list = ALL.filter(e => isSale(e) && e.due > 0);
    contentHtml = list.length ? list.map(row).join('') : '<div class="empty">No pending amounts to receive</div>';
  } 
  else if (type === 'pay') {
    title = `Pending To Pay (Overall Due)`;
    const list = ALL.filter(e => !isSale(e) && e.due > 0);
    contentHtml = list.length ? list.map(row).join('') : '<div class="empty">No pending amounts to pay</div>';
  } 
  else if (type === 'profit') {
    title = `Profit Breakdown (${m})`;
    const p = profitOf(monthEntries);
    const salesList = monthEntries.filter(isSale);
    const expList = monthEntries.filter(e => e.kind === 'Expenses');
    
    contentHtml = `
      <div class="box" style="margin-bottom:12px; background:#f8f9fa;">
        <div class="crow"><span>Total Sales</span><b class="g">${rs(p.sales)}</b></div>
        <div class="crow"><span>Estimated Cost of Items Sold</span><b class="r">${rs(p.cost)}</b></div>
        <div class="crow"><span>Total Expenses</span><b class="r">${rs(p.exp)}</b></div>
        <div class="crow total" style="border-top:1px solid var(--line);margin-top:6px;padding-top:6px;">
          <span>Net Profit</span><b class="${p.profit >= 0 ? 'g' : 'r'}">${rs(p.profit)}</b>
        </div>
        ${p.missing ? '<small style="color:var(--red);display:block;margin-top:6px;">*Note: Some sold items lack purchase records, so their purchase cost is counted as ₹0.</small>' : ''}
      </div>
      <h3 style="font-size:16px;margin:10px 0;">Month's Sales</h3>
      ${salesList.length ? salesList.map(row).join('') : '<div class="empty">No sales</div>'}
      <h3 style="font-size:16px;margin:15px 0 10px;">Month's Expenses</h3>
      ${expList.length ? expList.map(row).join('') : '<div class="empty">No expenses</div>'}
    `;
  }

  $('modal-title').textContent = title;
  $('modal-body').innerHTML = contentHtml;
  $('detail-modal').classList.remove('hide');
}

function closeDetail() {
  $('detail-modal').classList.add('hide');
}

// Close modal when clicking outside the box content
window.addEventListener('click', e => {
  const modal = $('detail-modal');
  if (e.target === modal) {
    closeDetail();
  }
});