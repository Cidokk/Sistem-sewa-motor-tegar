/* =========================================================
   Utils: helpers, format, icons, charts, UI primitives
   ========================================================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const pad = n => String(n).padStart(2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const rp = n => 'Rp ' + Math.round(n || 0).toLocaleString('id-ID');
const rpShort = n => {
  n = Math.round(n || 0);
  if (n >= 1e9) return 'Rp ' + (n / 1e9).toFixed(1).replace('.', ',') + ' M';
  if (n >= 1e6) return 'Rp ' + (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',').replace(',0', '') + ' jt';
  if (n >= 1e3) return 'Rp ' + Math.round(n / 1e3) + ' rb';
  return 'Rp ' + n;
};
const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const fmtDate = d => { d = new Date(d); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const fmtDateShort = d => { d = new Date(d); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const fmtTime = d => { d = new Date(d); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDT = d => `${fmtDate(d)}, ${fmtTime(d)}`;
const fmtDTShort = d => `${fmtDateShort(d)} ${fmtTime(d)}`;
const toLocalInput = d => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`; };
const toDateInput = d => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const addHours = (d, n) => new Date(+new Date(d) + n * 36e5);
const rentDays = (s, e) => Math.max(1, Math.ceil((new Date(e) - new Date(s)) / 864e5 - 0.0001));

function durText(ms) {
  ms = Math.abs(ms);
  const m = Math.floor(ms / 6e4), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (m < 60) return `${Math.max(1, m)} menit`;
  if (h < 24) return `${h} jam${m % 60 ? ' ' + (m % 60) + ' mnt' : ''}`;
  return `${d} hari${h % 24 ? ' ' + (h % 24) + ' jam' : ''}`;
}
const relTime = t => { const diff = new Date(t) - Date.now(); return diff >= 0 ? `dalam ${durText(diff)}` : `${durText(diff)} lalu`; };

/* ---------- Icons (lucide style) ---------- */
const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  bike: '<circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm-3 11.5V14l-3-3 4-3 2 3h2"/>',
  calendarPlus: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 14v4M10 16h4"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2z"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  bank: '<path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l8 5H4z"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4M20 17v3"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  trendUp: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  trendDown: '<path d="m22 17-8.5-8.5-5 5L2 7"/><path d="M16 17h6v-6"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8H8M16 12H8M12 16H8"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  timerPlus: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4M10 2h4M10 13h4"/>',
  sparkles: '<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/><path d="M19 3v4M17 5h4"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0"/>',
  store: '<path d="M3 9l1.5-5h15L21 9M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V9zM5 13v8h14v-8"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18M7 6h1v4M16.71 13.88l.7.71-2.82 2.82"/>',
};
const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
const bikeArt = () => `<svg class="bike-art" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="14" cy="44" r="9"/><circle cx="50" cy="44" r="9"/><circle cx="14" cy="44" r="2.5" fill="currentColor"/><circle cx="50" cy="44" r="2.5" fill="currentColor"/><path d="M14 44h14l8-12h10l4 12"/><path d="M28 44l-4-14h-8"/><path d="M36 32l-3-10h7l3 3"/><path d="M22 30h14"/><path d="M40 22l4-2"/></svg>`;

/* ---------- Charts (pure SVG) ---------- */
let _chartId = 0;
function niceMax(v) {
  if (v <= 0) return 100000;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function barChart(labels, values, opt = {}) {
  const id = ++_chartId;
  const W = 800, H = opt.h || 290, pl = 66, pr = 10, pt = 14, pb = 34;
  const max = niceMax(Math.max(...values, 0));
  const n = values.length, iw = W - pl - pr, ih = H - pt - pb, cw = iw / n;
  const bw = Math.max(4, Math.min(34, cw * 0.62));
  const fmt = opt.fmt || rpShort, tipFmt = opt.tipFmt || rp;
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const y = pt + ih - (ih * i) / 4;
    g += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="grid"/><text x="${pl - 10}" y="${y + 4}" text-anchor="end" class="axis">${fmt((max * i) / 4)}</text>`;
  }
  const step = Math.ceil(n / 12);
  let bars = '', pts = [];
  values.forEach((v, i) => {
    const h = v > 0 ? Math.max(3, (ih * v) / max) : 0;
    const x = pl + cw * i + (cw - bw) / 2, y = pt + ih - h;
    const tip = `${labels[i]} • ${tipFmt(v)}${opt.extra ? ' • ' + opt.extra[i] : ''}`;
    bars += `<g class="bar" data-tip="${esc(tip)}"><rect x="${pl + cw * i}" y="${pt}" width="${cw}" height="${ih}" fill="transparent"/><rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="${Math.min(8, bw / 2)}" fill="url(#bgr${id})"/></g>`;
    if (i % step === 0) bars += `<text x="${pl + cw * i + cw / 2}" y="${H - 10}" text-anchor="middle" class="axis">${esc(labels[i])}</text>`;
    pts.push([pl + cw * i + cw / 2, y]);
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img"><defs><linearGradient id="bgr${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#111827"/><stop offset=".55" stop-color="#4b5563"/><stop offset="1" stop-color="#9ca3af" stop-opacity=".28"/></linearGradient></defs>${g}${bars}</svg>`;
}
function donutChart(segs, label, value) {
  const r = 62, C = 2 * Math.PI * r, total = segs.reduce((s, x) => s + x.value, 0);
  let acc = 0, arcs = '';
  if (total > 0) segs.forEach(s => {
    if (!s.value) return;
    const len = (C * s.value) / total;
    arcs += `<circle r="${r}" cx="80" cy="80" fill="none" stroke="${s.color}" stroke-width="18" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-acc}" data-tip="${esc(s.label)} • ${rp(s.value)}"/>`;
    acc += len;
  });
  return `<svg viewBox="0 0 160 160" class="donut"><circle r="${r}" cx="80" cy="80" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="18"/><g transform="rotate(-90 80 80)">${arcs}</g><text x="80" y="76" text-anchor="middle" class="donut-l">${esc(label)}</text><text x="80" y="97" text-anchor="middle" class="donut-v">${esc(value)}</text></svg>`;
}
/* Decorative QR pattern for demo (NOT a real payment QR) */
function demoQR(seed = 'QRIS') {
  const n = 29; let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const rnd = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296);
  const finder = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7" fill="#111"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#111"/>`;
  const inFinder = (x, y) => (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
  let cells = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!inFinder(x, y) && rnd() > 0.52) cells += `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`;
  return `<svg viewBox="-1 -1 ${n + 2} ${n + 2}" shape-rendering="crispEdges"><rect x="-1" y="-1" width="${n + 2}" height="${n + 2}" fill="#fff"/><g fill="#111">${cells}</g>${finder(0, 0)}${finder(n - 7, 0)}${finder(0, n - 7)}</svg>`;
}

/* ---------- Toast ---------- */
function toast(msg, type = 'success') {
  const ic = { success: 'checkCircle', error: 'x', warn: 'alert', info: 'bell' }[type] || 'checkCircle';
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<div class="t-ic">${icon(ic)}</div><div>${msg}</div>`;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 3200);
}

/* ---------- Modal ---------- */
const modalStack = [];
function openModal(html, opt = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${opt.size || ''}">${html}</div>`;
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) closeModal(); });
  document.body.appendChild(wrap);
  modalStack.push(wrap);
  document.body.style.overflow = 'hidden';
  return wrap;
}
function closeModal() {
  const m = modalStack.pop();
  if (m) m.remove();
  if (!modalStack.length) document.body.style.overflow = '';
}
function closeAllModals() { while (modalStack.length) closeModal(); }
function confirmDialog({ title, msg, ok = 'Ya, lanjutkan', type = 'primary', ic = 'alert' }) {
  return new Promise(resolve => {
    const colors = { primary: 'rgba(139,92,246,.25);color:#c4b5fd', danger: 'rgba(244,63,94,.2);color:#fda4af', success: 'rgba(16,185,129,.2);color:#6ee7b7' };
    const m = openModal(`
      <div class="modal-body" style="padding-top:26px">
        <div class="confirm-ic" style="background:${colors[type]}">${icon(ic)}</div>
        <h3 style="font-size:19px;font-weight:800">${title}</h3>
        <p class="muted" style="font-size:14px;line-height:1.6">${msg}</p>
      </div>
      <div class="modal-foot"><button class="btn ghost" data-r="0">Batal</button><button class="btn ${type}" data-r="1">${ok}</button></div>`, { size: '' });
    m.querySelector('.modal').style.maxWidth = '440px';
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      closeModal();
      resolve(b.dataset.r === '1');
    });
  });
}

/* ---------- Tooltip ---------- */
document.addEventListener('mouseover', e => {
  const t = e.target.closest('[data-tip]');
  const tip = $('#tooltip');
  if (!tip) return;
  if (t) { tip.textContent = t.dataset.tip; tip.classList.add('show'); } else tip.classList.remove('show');
});
document.addEventListener('mousemove', e => {
  const tip = $('#tooltip');
  if (tip && tip.classList.contains('show')) { tip.style.left = e.clientX + 'px'; tip.style.top = e.clientY - 8 + 'px'; }
});
