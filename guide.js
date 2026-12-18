// ====== GUIDE: first-time tour + tips + help ======
// Text badalna ho to sirf neeche ke STEPS / TIPS / FAQ arrays edit karein.
const STEPS = [
  { tab:'home', title:'Namaste! 👋', text:'Ye app aapki dukan ka poora hisaab rakhta hai: bikri, kharid, kharcha, udhaar aur stock. 1 minute me dikhate hain kaise chalana hai.' },
  { tab:'add', type:'Sales', hl:'nav [data-t=add]', title:'1. Naya hisaab daalna', text:'Neeche "+ Add" dabayein. Upar Sale (bikri), Purchase (maal kharida) ya Expense (kharcha) chunein. Item ka naam, kitna (Qty) aur daam (Price) bharein. Total apne aap ban jayega. Phir "Save" dabayein.' },
  { tab:'add', type:'Sales', hl:'#seg-pay', title:'2. Udhaar kaise likhein', text:'Agar customer ne poore paise nahi diye to "Pay later (Udhaar)" chunein, customer ka naam likhein aur jitne paise mile wo bharein. Baaki paise Pending me dikhenge.' },
  { tab:'home', hl:'.stats', title:'3. Home: dukan ek nazar me', text:'Yahan is mahine ki bikri, kharcha, kitne paise lene hain / dene hain aur profit dikhta hai. Kisi bhi dabbe ko dabayein to poori detail khul jayegi. Upar se mahina badal sakte hain.' },
  { tab:'home', hl:'#c-body', title:'4. Din ka hisaab (Day closing)', text:'Raat ko dukan band karte waqt yahan dekhein aaj kitna aaya, kitna gaya aur galle me kitna hona chahiye. "Send on WhatsApp" se ye apne aap bhej sakte hain.' },
  { tab:'due', hl:'nav [data-t=due]', title:'5. Pending: udhaar ka hisaab', text:'Yahan har party ka lena-dena dikhta hai. Party par dabayein, phir "Got money" (paise mile) dabayein, ya "Remind on WhatsApp" se yaad dilayein. Phone number bhi yahin jodein.' },
  { tab:'stock', hl:'nav [data-t=stock]', title:'6. Stock: kitna maal bacha', text:'Jab aap Purchase likhte hain maal badhta hai, Sale likhte hain maal ghatta hai. Jo maal kam bacha hai wo "Low" laal rang me upar dikhega.' },
  { tab:'hist', hl:'nav [data-t=hist]', title:'7. History: purana hisaab', text:'Yahan kisi bhi din ya mahine ki entries dekh sakte hain, naam se dhoondh sakte hain. Galti ho to Edit ya Delete dabayein. Sale ka "Bill" bhi yahin se WhatsApp par bhej sakte hain. "Download Excel file" se poora hisaab Excel me mil jata hai.' },
  { tab:'home', hl:'.help-btn', title:'Bas itna hi! ✅', text:'Kabhi bhi kuch bhool jayein to upar "? Help" dabayein. Wahan sab sawalon ke jawab aur ye tour dobara dekhne ka button milega.' }
];

const TIPS = {
  home: '<b>Home:</b> Yahan dukan ka poora saar hai. Kisi bhi dabbe par dabayein to detail dikhegi. Naya hisaab likhne ke liye neeche <b>+ Add</b> dabayein.',
  add: '<b>Entry:</b> Pehle Sale / Purchase / Expense chunein, phir item, qty aur price bharein, aakhir me <b>Save</b>. Poore paise na mile hon to <b>Pay later (Udhaar)</b> chunein.',
  due: '<b>Pending:</b> Jis party se paise lene ya dene hain unki list. Party par dabayein, phir paise mile / diye likh sakte hain.',
  stock: '<b>Stock:</b> Ye apne aap banta hai. Purchase se maal badhta hai, Sale se ghatta hai. Kuch likhne ki zarurat nahi.',
  hist: '<b>History:</b> Purani entries dekhein, dhoondhein, Edit / Delete karein ya Excel me download karein.'
};

const FAQ = [
  ['Bikri (Sale) kaise likhein?', '"+ Add" dabayein, upar <b>Sale</b> chunein, item ka naam, Qty, Price bharein aur <b>Save</b> dabayein.'],
  ['Customer ne udhaar liya, kaise likhein?', '"+ Add" me <b>Pay later (Udhaar)</b> chunein, customer ka naam likhein, jitne paise mile wo bharein. Baaki paise <b>Pending</b> tab me dikhenge.'],
  ['Udhaar ke paise wapas aaye to?', '<b>Pending</b> tab me customer ka naam dabayein, phir <b>Got money</b> dabayein aur kitne paise mile wo likhein.'],
  ['Ek bill me kai item kaise daalein?', 'Item bharne ke baad <b>+ Add another item</b> dabayein. Jitne chahiye utne item jod sakte hain.'],
  ['Galti ho gayi, kaise sudharein?', '<b>History</b> tab me entry dhoondhein aur <b>Edit</b> ya <b>Delete</b> dabayein.'],
  ['Customer ko bill kaise bhejein?', 'Sale ki entry me <b>Bill</b> dabayein, phir <b>Send on WhatsApp</b> ya Print / PDF chunein.'],
  ['Paise yaad kaise dilayein?', '<b>Pending</b> me party kholein aur <b>Remind on WhatsApp</b> dabayein. Pehle party ka phone number jodna hoga.'],
  ['Profit kaise nikalta hai?', 'Profit = Bikri − bika hua maal ki kharid keemat − kharcha. Sahi profit ke liye maal ki Purchase entry bhi zaroor likhein.'],
  ['Internet na ho to?', 'Entry phone me save ho jati hai aur internet aate hi apne aap chali jati hai. Upar peela dabba dikhega.'],
  ['Hisaab Excel me chahiye?', '<b>History</b> tab me <b>Download Excel file</b> dabayein.']
];

const GKEY = 'guide1';
let TOUR_I = 0;
const gstore = () => store.get(GKEY, { seen: false, tips: {} });
const gsave = o => store.set(GKEY, o);

function clearHl() { document.querySelectorAll('.tour-hl').forEach(x => x.classList.remove('tour-hl')); }

function showStep(i) {
  TOUR_I = i;
  const s = STEPS[i];
  clearHl();
  if (s.type) setType(s.type);
  go(s.tab);
  if (s.hl) { const el = document.querySelector(s.hl); if (el) el.classList.add('tour-hl'); }
  const last = i === STEPS.length - 1;
  $('tour').innerHTML = `<div class="tour-card">
    <div class="tour-top"><span>Step ${i + 1} / ${STEPS.length}</span>${last ? '' : '<button type="button" onclick="endTour()">Skip</button>'}</div>
    <h3>${s.title}</h3><p>${s.text}</p>
    <div class="tour-dots">${STEPS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
    <div class="tour-btns">
      ${i > 0 ? '<button type="button" class="btn alt" onclick="showStep(' + (i - 1) + ')">← Peeche</button>' : ''}
      <button type="button" class="btn" onclick="${last ? 'endTour()' : 'showStep(' + (i + 1) + ')'}">${last ? 'Shuru karein ✓' : 'Aage →'}</button>
    </div></div>`;
  $('tour').classList.remove('hide');
}

function startTour() { closeDetail(); showStep(0); }
function endTour() {
  clearHl();
  $('tour').classList.add('hide');
  const g = gstore(); g.seen = true; gsave(g);
  setType('Sales'); go('home');
}

function openHelp() {
  $('modal-title').textContent = 'Madad (Help)';
  $('modal-body').innerHTML =
    `<div class="btnrow" style="margin-bottom:12px"><button type="button" class="btn" onclick="startTour()">▶ Tour dekhein</button>
     <button type="button" class="btn alt" onclick="resetTips()">Tips dobara dikhayein</button></div>` +
    FAQ.map(f => `<details class="faq"><summary>${f[0]}</summary><div>${f[1]}</div></details>`).join('');
  $('detail-modal').classList.remove('hide');
}

function dismissTip(k) {
  const g = gstore(); g.tips[k] = 1; gsave(g);
  const el = document.querySelector('.tip[data-tip="' + k + '"]'); if (el) el.remove();
}
function resetTips() {
  const g = gstore(); g.tips = {}; gsave(g);
  insertTips(); closeDetail(); toast('Tips wapas dikha diye');
}
function insertTips() {
  const g = gstore();
  document.querySelectorAll('.tip').forEach(x => x.remove());
  Object.keys(TIPS).forEach(k => {
    if (g.tips[k]) return;
    const sec = $('t-' + k); if (!sec) return;
    const d = document.createElement('div');
    d.className = 'tip'; d.dataset.tip = k;
    d.innerHTML = `<span>${TIPS[k]}</span><button type="button" onclick="dismissTip('${k}')">Samajh gaya ✓</button>`;
    sec.prepend(d);
  });
}

insertTips();
if (!gstore().seen) setTimeout(startTour, 600);
