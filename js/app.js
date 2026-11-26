/* =========================================================
   App: routing, pages, actions
   ========================================================= */
const App = {
  route: 'dashboard',
  state: {
    motorFilter: 'all', motorSearch: '',
    rentTab: 'active',
    histPeriod: 'week', histDate: '', histSearch: '', histStatus: 'all', histMethod: 'all',
    cfPeriod: 'month',
    lbPeriod: 'month',
  },
};

const RSTATE = {
  ongoing: { label: 'Sedang Disewa', cls: 'b-dark' },
  overdue: { label: 'Terlambat', cls: 'b-rose' },
  scheduled: { label: 'Dijadwalkan', cls: 'b-slate' },
  returned: { label: 'Selesai', cls: 'b-emerald' },
  cancelled: { label: 'Dibatalkan', cls: 'b-muted' },
};
const PAY = {
  transfer: { label: 'Transfer', icon: 'bank', color: '#18181b' },
  qris: { label: 'QRIS', icon: 'qr', color: '#52525b' },
  cash: { label: 'Tunai', icon: 'cash', color: '#9ca3af' },
};
const PERIODS = { today: 'Hari Ini', week: '7 Hari', month: '30 Hari', quarter: '3 Bulan', all: 'Semua' };

/* ---------- Domain helpers ---------- */
function rentalState(r, now = Date.now()) {
  if (r.status === 'cancelled') return 'cancelled';
  if (r.status === 'returned') return 'returned';
  if (now < +new Date(r.start)) return 'scheduled';
  if (now > +new Date(r.end)) return 'overdue';
  return 'ongoing';
}
function calcOvertime(r, now = Date.now()) {
  if (r.status === 'cancelled' || r.status === 'returned') return { hours: 0, rate: 0, fee: 0, daily: 0, lateMs: 0 };
  const lateMs = now - new Date(r.end);
  if (lateMs <= 0) return { hours: 0, rate: 0, fee: 0, daily: 0, lateMs: 0 };
  const m = motorOf(r);
  const daily = m ? m.pricePerDay : Math.round((r.price || 0) / rentDays(r.start, r.end));
  const rate = Math.round(daily * 0.1); // 10% dari harga per hari per jam
  const hours = Math.ceil(lateMs / 3600000);
  return { hours, rate, fee: hours * rate, daily, lateMs };
}
const rTotal = r => (r.price || 0) + (r.lateFee || 0);
const isLive = r => r.status !== 'cancelled' && r.status !== 'returned';
const motorOf = r => Store.motor(r.motorId);
const mName = r => (motorOf(r) || r.motorSnap || {}).name || 'Motor dihapus';
const mPlate = r => (motorOf(r) || r.motorSnap || {}).plate || '-';
const mGrad = r => themeGrad((motorOf(r) || {}).theme);

function motorState(m) {
  const rs = Store.data.rentals.filter(r => r.motorId === m.id && isLive(r));
  const cur = rs.find(r => ['ongoing', 'overdue'].includes(rentalState(r)));
  const next = rs.filter(r => rentalState(r) === 'scheduled').sort((a, b) => new Date(a.start) - new Date(b.start))[0];
  if (cur) return { key: 'rented', rental: cur, overdue: rentalState(cur) === 'overdue', next };
  if (m.maintenance) return { key: 'maintenance', next };
  return { key: 'available', next };
}
function findConflict(motorId, start, end, excludeId) {
  return Store.data.rentals.find(r => r.motorId === motorId && r.id !== excludeId && isLive(r) && new Date(r.start) < end && new Date(r.end) > start);
}
function periodRange(key, ref = new Date()) {
  const end = +addDays(startOfDay(ref), 1);
  const days = { today: 1, week: 7, month: 30, quarter: 90 }[key];
  if (!days) return [0, Infinity];
  return [+addDays(startOfDay(ref), -(days - 1)), end];
}
const inRange = (r, [a, b]) => { const t = +new Date(r.start); return t >= a && t < b; };
const paidOf = rs => rs.filter(r => r.status !== 'cancelled' && r.paymentStatus === 'paid');
const sumTotal = rs => rs.reduce((s, r) => s + rTotal(r), 0);

function buckets(key) {
  const today0 = startOfDay(new Date());
  const out = [];
  if (key === 'today') {
    for (let h = 0; h < 24; h++) out.push({ a: +addHours(today0, h), b: +addHours(today0, h + 1), label: pad(h) + ':00', long: `${pad(h)}:00 - ${pad(h + 1)}:00` });
  } else if (key === 'week' || key === 'month') {
    const n = key === 'week' ? 7 : 30;
    for (let i = n - 1; i >= 0; i--) {
      const d = addDays(today0, -i);
      out.push({ a: +d, b: +addDays(d, 1), label: key === 'week' ? `${DAYS[d.getDay()]} ${d.getDate()}` : `${d.getDate()}/${d.getMonth() + 1}`, long: `${DAYS[d.getDay()]}, ${fmtDate(d)}` });
    }
  } else {
    const start = addDays(today0, -89);
    for (let i = 0; i < 90; i += 7) {
      const a = addDays(start, i), b = addDays(start, Math.min(i + 7, 90));
      out.push({ a: +a, b: +b, label: fmtDateShort(a), long: `${fmtDateShort(a)} – ${fmtDateShort(addDays(b, -1))}` });
    }
  }
  return out;
}
function leaderboard(range) {
  const map = {};
  Store.data.motors.forEach(m => (map[m.id] = { m, count: 0, days: 0, revenue: 0 }));
  Store.data.rentals.forEach(r => {
    if (r.status === 'cancelled' || !map[r.motorId] || !inRange(r, range)) return;
    const x = map[r.motorId];
    x.count++;
    x.days += rentDays(r.start, r.end);
    if (r.paymentStatus === 'paid') x.revenue += rTotal(r);
  });
  return Object.values(map);
}
function motorTotals(id) {
  const rs = Store.data.rentals.filter(r => r.motorId === id && r.status !== 'cancelled');
  return { count: rs.length, revenue: sumTotal(paidOf(rs)) };
}

/* ---------- Shared UI builders ---------- */
const stateBadge = r => { const s = RSTATE[rentalState(r)]; return `<span class="badge ${s.cls}">${s.label}</span>`; };
const payBadge = r => r.status === 'cancelled' ? '<span class="badge b-muted">—</span>' : r.paymentStatus === 'paid' ? '<span class="badge b-emerald">Lunas</span>' : '<span class="badge b-amber">Belum Dikonfirmasi</span>';
const methodTag = m => `<span class="badge nodot b-muted">${icon(PAY[m].icon)} ${PAY[m].label}</span>`;
const seg = (key, options) => `<div class="seg">${Object.entries(options).map(([v, l]) => `<button class="${App.state[key] === v ? 'active' : ''}" data-action="set" data-key="${key}" data-val="${v}">${l}</button>`).join('')}</div>`;
const emptyState = (ic, title, text, btn = '') => `<div class="empty"><div class="empty-ic">${icon(ic)}</div><b>${title}</b><p>${text}</p>${btn}</div>`;
function statCard(label, value, ic, { variant = '', sub = '' } = {}) {
  return `<div class="card stat ${variant}"><div class="stat-top"><span class="stat-label">${label}</span><span class="stat-icon">${icon(ic)}</span></div><div class="stat-value">${value}</div><div class="stat-sub">${sub}</div></div>`;
}
function trendBadge(cur, prev) {
  if (!prev && !cur) return '<span class="trend up">0%</span>';
  if (!prev) return `<span class="trend up">${icon('trendUp')} baru</span>`;
  const p = ((cur - prev) / prev) * 100;
  return `<span class="trend ${p >= 0 ? 'up' : 'down'}">${icon(p >= 0 ? 'trendUp' : 'trendDown')} ${Math.abs(p).toFixed(1).replace('.', ',')}%</span>`;
}
function activeRentalItem(r) {
  const st = rentalState(r);
  const ot = calcOvertime(r);
  const s = +new Date(r.start), e = +new Date(r.end), now = Date.now();
  const pct = st === 'overdue' ? 100 : Math.min(100, Math.max(2, ((now - s) / (e - s)) * 100));
  const when = st === 'overdue'
    ? `<span class="badge b-rose">Telat ${durText(now - e)}</span>`
    : `<span class="badge b-slate">Kembali ${relTime(e)}</span>`;
  return `<div class="list-item">
    <div class="li-icon" style="background:${mGrad(r)}">${icon('bike')}</div>
    <div class="li-main" data-action="rental-detail" data-id="${r.id}" style="cursor:pointer">
      <b>${esc(mName(r))}</b><span class="plate-sm">${esc(mPlate(r))}</span>
      <div class="li-sub">${icon('user', 'sm')} ${esc(r.customer.name)} · ${fmtDTShort(r.start)} → <b>${fmtDTShort(r.end)}</b></div>
      ${ot.hours > 0 ? `<div class="overtime-pill">${icon('alert', 'sm')} Overtime ${ot.hours} jam × ${rpShort(ot.rate)} = +${rp(ot.fee)}</div>` : ''}
      <div class="progress ${st === 'overdue' ? 'late' : ''}"><span style="width:${pct}%"></span></div>
    </div>
    <div class="li-side">${when}<div class="row">
      ${r.paymentStatus === 'pending' ? `<button class="btn-sm warn" data-action="confirm-pay" data-id="${r.id}" title="Konfirmasi saldo/uang masuk">${icon(PAY[r.paymentMethod].icon)} Konfirmasi</button>` : ''}
      <button class="btn-sm" data-action="extend" data-id="${r.id}" title="Perpanjang">${icon('timerPlus')}</button>
      <button class="btn-sm success" data-action="return" data-id="${r.id}">${icon('undo')} Kembali</button>
    </div></div>
  </div>`;
}

/* =========================================================
   PAGES
   ========================================================= */
const PAGES = {
  dashboard: { title: 'Dashboard', sub: 'Ringkasan bisnis rental motor Anda', render: renderDashboard },
  motor: { title: 'Armada Motor', sub: 'Kelola semua unit motor yang Anda miliki', render: renderMotors },
  sewa: { title: 'Penyewaan', sub: 'Motor yang sedang disewa, terjadwal & pembayaran', render: renderRentals },
  riwayat: { title: 'Riwayat Sewa', sub: 'Histori lengkap penyewaan per hari, minggu, hingga bulan', render: renderHistory },
  cashflow: { title: 'Cashflow & Omset', sub: 'Pantau pemasukan dari penyewaan motor', render: renderCashflow },
  leaderboard: { title: 'Leaderboard Motor', sub: 'Motor paling laris & paling menghasilkan', render: renderLeaderboard },
  pengaturan: { title: 'Pengaturan', sub: 'Profil usaha, rekening, QRIS & data', render: renderSettings },
};

/* ---------- Dashboard ---------- */
function renderDashboard() {
  const S = Store.data;
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 19 ? 'Selamat sore' : 'Selamat malam';
  if (!S.motors.length) {
    return `<div class="card fade hero"><div><h2>${greet}, ${esc(S.settings.ownerName)} 👋</h2><p>Mulai kelola bisnis rental Anda. Tambahkan motor yang Anda miliki, atau coba aplikasi dengan data demo agar bisa melihat semua fitur.</p></div>
      <div class="hero-actions"><button class="btn white" data-action="add-motor">${icon('plus')} Tambah Motor</button><button class="btn glass-w" data-action="load-demo">${icon('sparkles')} Muat Data Demo</button></div></div>
      <div class="card">${emptyState('bike', 'Belum ada motor', 'Armada Anda masih kosong. Tambahkan motor pertama untuk mulai mencatat penyewaan.', `<button class="btn primary" data-action="add-motor">${icon('plus')} Tambah Motor</button>`)}</div>`;
  }
  const today = periodRange('today'), month = periodRange('month');
  const yest = [today[0] - 864e5, today[0]];
  const prevMonth = [month[0] - 30 * 864e5, month[0]];
  const revToday = sumTotal(paidOf(S.rentals.filter(r => inRange(r, today))));
  const revYest = sumTotal(paidOf(S.rentals.filter(r => inRange(r, yest))));
  const revMonth = sumTotal(paidOf(S.rentals.filter(r => inRange(r, month))));
  const revPrevMonth = sumTotal(paidOf(S.rentals.filter(r => inRange(r, prevMonth))));
  const states = S.motors.map(m => motorState(m));
  const avail = states.filter(s => s.key === 'available').length;
  const rented = states.filter(s => s.key === 'rented').length;
  const maint = states.filter(s => s.key === 'maintenance').length;
  const active = S.rentals.filter(r => ['ongoing', 'overdue'].includes(rentalState(r))).sort((a, b) => new Date(a.end) - new Date(b.end));
  const overdue = active.filter(r => rentalState(r) === 'overdue').length;
  const pending = S.rentals.filter(r => r.status !== 'cancelled' && r.paymentStatus === 'pending');
  const pendingSum = sumTotal(pending);
  const upcoming = S.rentals.filter(r => rentalState(r) === 'scheduled').sort((a, b) => new Date(a.start) - new Date(b.start)).slice(0, 4);
  const bs = buckets('week');
  const vals = bs.map(b => sumTotal(paidOf(S.rentals.filter(r => inRange(r, [b.a, b.b])))));
  const cnts = bs.map(b => S.rentals.filter(r => r.status !== 'cancelled' && inRange(r, [b.a, b.b])).length + ' transaksi');
  const top = leaderboard(month).sort((a, b) => b.revenue - a.revenue).slice(0, 4);
  const topMax = Math.max(1, ...top.map(x => x.revenue));
  const util = S.motors.length ? Math.round((rented / S.motors.length) * 100) : 0;

  return `
  <div class="card fade hero">
    <div><h2>${greet}, ${esc(S.settings.ownerName)} 👋</h2>
      <p>Hari ini ${rented} motor sedang disewa${overdue ? `, <b>${overdue} terlambat dikembalikan</b>` : ''}${pending.length ? ` dan ${pending.length} pembayaran menunggu konfirmasi saldo masuk` : ''}. Utilisasi armada ${util}%.</p></div>
    <div class="hero-actions"><button class="btn white" data-action="new-rental">${icon('calendarPlus')} Catat Sewa Baru</button><a class="btn glass-w" href="#motor">${icon('bike')} Lihat Armada</a></div>
  </div>
  <div class="grid-4">
    ${statCard('Omset Hari Ini', rp(revToday), 'wallet', { variant: 'solid', sub: `${trendBadge(revToday, revYest)} vs kemarin` })}
    ${statCard('Omset 30 Hari', rp(revMonth), 'coins', { variant: 'fade', sub: `${trendBadge(revMonth, revPrevMonth)} vs 30 hari sebelumnya` })}
    ${statCard('Motor Tersedia', `${avail}<span class="muted" style="font-size:15px"> / ${S.motors.length}</span>`, 'bike', { sub: `<span class="badge b-dark">${rented} disewa</span>${maint ? `<span class="badge b-amber">${maint} perawatan</span>` : ''}` })}
    ${statCard('Menunggu Konfirmasi', rp(pendingSum), 'checkCircle', { sub: pending.length ? `<span class="badge b-amber">${pending.length} pembayaran belum dikonfirmasi</span>` : '<span class="badge b-emerald">Semua lunas</span>' })}
  </div>
  <div class="grid-21">
    <div class="card">
      <div class="card-head"><div><h3>${icon('trendUp')} Omset 7 Hari Terakhir</h3><p>Total ${rp(sumTotal([].concat(...bs.map(b => paidOf(S.rentals.filter(r => inRange(r, [b.a, b.b])))))))}</p></div><a href="#cashflow" class="card-link">Lihat cashflow →</a></div>
      ${barChart(bs.map(b => b.label), vals, { extra: cnts, h: 260 })}
    </div>
    <div class="card">
      <div class="card-head"><div><h3>${icon('trophy')} Top Motor</h3><p>Penghasil terbesar 30 hari</p></div><a href="#leaderboard" class="card-link">Semua →</a></div>
      <div class="list">${top.map((x, i) => `<div class="rank-row"><div class="rank-num" style="${i === 0 ? 'background:#111827;color:#fff' : ''}">${i + 1}</div>
        <div><b class="sm">${esc(x.m.name)}</b><span class="plate-sm">${esc(x.m.plate)}</span><div class="progress"><span style="width:${(x.revenue / topMax) * 100}%"></span></div></div>
        <div class="rank-val">${rpShort(x.revenue)}<small>${x.count}x sewa</small></div></div>`).join('')}</div>
    </div>
  </div>
  <div class="grid-2">
    <div class="card">
      <div class="card-head"><div><h3>${icon('clock')} Sedang Disewa</h3><p>${active.length} motor di luar · urut jadwal kembali</p></div><a href="#sewa" class="card-link">Kelola →</a></div>
      <div class="list">${active.length ? active.slice(0, 6).map(activeRentalItem).join('') : emptyState('bike', 'Tidak ada motor yang disewa', 'Semua motor sedang di garasi.')}</div>
    </div>
    <div style="display:flex;flex-direction:column;gap:16px">
      <div class="card">
        <div class="card-head"><div><h3>${icon('checkCircle')} Perlu Konfirmasi Pembayaran</h3><p>Pastikan saldo / uang sudah masuk sebelum konfirmasi</p></div></div>
        <div class="list">${pending.length ? pending.slice(0, 4).map(r => `<div class="list-item"><div class="li-icon" style="background:var(--grad-dark)">${icon(PAY[r.paymentMethod].icon)}</div>
          <div class="li-main" data-action="rental-detail" data-id="${r.id}" style="cursor:pointer"><b>${esc(r.customer.name)}</b><div class="li-sub">${esc(mName(r))} · ${PAY[r.paymentMethod].label} · ${r.invoice}</div></div>
          <div class="li-side"><b>${rp(rTotal(r))}</b><button class="btn-sm success" data-action="confirm-pay" data-id="${r.id}">${icon('check')} Saldo Masuk</button></div></div>`).join('') : emptyState('checkCircle', 'Semua pembayaran beres', 'Tidak ada pembayaran yang menunggu konfirmasi.')}</div>
      </div>
      <div class="card">
        <div class="card-head"><div><h3>${icon('calendar')} Jadwal Mendatang</h3><p>Booking yang belum dimulai</p></div></div>
        <div class="list">${upcoming.length ? upcoming.map(r => `<div class="list-item" data-action="rental-detail" data-id="${r.id}" style="cursor:pointer"><div class="li-icon" style="background:${mGrad(r)}">${icon('calendar')}</div>
          <div class="li-main"><b>${esc(mName(r))}</b><span class="plate-sm">${esc(mPlate(r))}</span><div class="li-sub">${esc(r.customer.name)} · ${fmtDTShort(r.start)} → ${fmtDTShort(r.end)}</div></div>
          <div class="li-side"><span class="badge b-slate">${relTime(r.start)}</span></div></div>`).join('') : emptyState('calendar', 'Belum ada jadwal', 'Booking ke depan akan muncul di sini.')}</div>
      </div>
    </div>
  </div>`;
}

/* ---------- Motors ---------- */
function renderMotors() {
  const S = Store.data, st = App.state;
  const q = st.motorSearch.toLowerCase();
  const all = S.motors.map(m => ({ m, s: motorState(m) }));
  const count = k => all.filter(x => x.s.key === k).length;
  const list = all.filter(x => (st.motorFilter === 'all' || x.s.key === st.motorFilter) && (!q || `${x.m.name} ${x.m.plate} ${x.m.brand} ${x.m.color}`.toLowerCase().includes(q)));
  return `
  <div class="toolbar">
    ${seg('motorFilter', { all: `Semua (${all.length})`, available: `Tersedia (${count('available')})`, rented: `Disewa (${count('rented')})`, maintenance: `Perawatan (${count('maintenance')})` })}
    <div class="spacer"></div>
    <div class="search">${icon('search')}<input id="motorSearch" data-bind="motorSearch" placeholder="Cari nama, plat, merk…" value="${esc(st.motorSearch)}"></div>
    <button class="btn primary" data-action="add-motor">${icon('plus')} Tambah Motor</button>
  </div>
  ${list.length ? `<div class="motor-grid">${list.map(({ m, s }) => motorCard(m, s)).join('')}</div>`
    : `<div class="card">${S.motors.length ? emptyState('search', 'Tidak ditemukan', 'Tidak ada motor yang cocok dengan filter.') : emptyState('bike', 'Belum ada motor', 'Tambahkan motor sesuai jumlah unit yang Anda miliki. Bisa tambah banyak unit sekaligus.', `<div class="hero-actions"><button class="btn primary" data-action="add-motor">${icon('plus')} Tambah Motor</button><button class="btn ghost" data-action="load-demo">${icon('sparkles')} Data Demo</button></div>`)}</div>`}`;
}
function motorCard(m, s) {
  const [c1, c2] = THEMES[m.theme] || THEMES.charcoal;
  const t = motorTotals(m.id);
  let badge, status;
  if (s.key === 'rented') {
    const r = s.rental;
    const ot = calcOvertime(r);
    badge = s.overdue ? '<span class="badge b-rose">Terlambat</span>' : '<span class="badge b-glass">Disewa</span>';
    status = `<div class="motor-status ${s.overdue ? 'overdue' : 'rented'}">Disewa <b>${esc(r.customer.name)}</b><br>Kembali: <b>${fmtDT(r.end)}</b><br><span class="${s.overdue ? 'text-rose' : 'text-dark'}">${s.overdue ? 'Terlambat ' + durText(Date.now() - new Date(r.end)) + (ot.hours ? ` · Overtime +${rp(ot.fee)}` : '') : relTime(r.end)}</span></div>`;
  } else if (s.key === 'maintenance') {
    badge = '<span class="badge b-amber">Perawatan</span>';
    status = `<div class="motor-status maint">${icon('wrench')} Sedang perawatan${m.notes ? ` — ${esc(m.notes)}` : ''}</div>`;
  } else {
    badge = '<span class="badge b-glass">Tersedia</span>';
    status = `<div class="motor-status">Siap disewa${s.next ? `<br>Booking berikutnya: <b>${fmtDTShort(s.next.start)}</b>` : ''}</div>`;
  }
  return `<div class="card motor-card">
    <div class="motor-head ${m.image ? 'has-photo' : ''}" style="--c1:${c1};--c2:${c2}">
      ${m.image ? `<img class="motor-photo" src="${m.image}" alt="${esc(m.name)}">` : ''}
      <div class="mh-top"><span class="plate">${esc(m.plate)}</span>${badge}</div>${m.image ? '' : bikeArt()}
    </div>
    <div class="motor-body">
      <div><h3>${esc(m.name)}</h3><div class="motor-meta">${esc(m.brand)} · ${esc(m.type)} · ${esc(m.year)} · ${esc(m.color)}</div></div>
      ${status}
      <div class="motor-price"><b>${rp(m.pricePerDay)}<span> /hari</span></b></div>
      <div class="motor-mini"><span>${icon('flame')} ${t.count}x disewa</span><span>${icon('coins')} ${rpShort(t.revenue)}</span></div>
      <div class="motor-actions">
        ${s.key === 'rented' ? `<button class="btn success" data-action="return" data-id="${s.rental.id}">${icon('undo')} Kembalikan</button>`
          : `<button class="btn primary" data-action="new-rental" data-id="${m.id}" ${s.key === 'maintenance' ? 'disabled' : ''}>${icon('calendarPlus')} Sewakan</button>`}
        <button class="icon-btn" data-action="toggle-maint" data-id="${m.id}" title="${m.maintenance ? 'Selesai perawatan' : 'Tandai perawatan'}">${icon('wrench')}</button>
        <button class="icon-btn" data-action="edit-motor" data-id="${m.id}" title="Edit">${icon('edit')}</button>
        <button class="icon-btn danger" data-action="del-motor" data-id="${m.id}" title="Hapus">${icon('trash')}</button>
      </div>
    </div></div>`;
}
function openMotorForm(id) {
  const m = id ? Store.motor(id) : null;
  const v = m || { name: '', brand: 'Honda', type: 'Matic', year: new Date().getFullYear(), color: '', plate: '', pricePerDay: '', theme: 'charcoal', notes: '', image: '' };
  let photoData = v.image || '';
  const brands = ['Honda', 'Yamaha', 'Suzuki', 'Kawasaki', 'Vespa', 'TVS', 'Lainnya'];
  const types = ['Matic', 'Bebek', 'Sport', 'Trail', 'Kopling', 'Listrik'];
  const md = openModal(`
    <div class="modal-head"><div><h3>${m ? 'Edit Motor' : 'Tambah Motor'}</h3><p class="muted">${m ? 'Perbarui data unit motor' : 'Tambahkan satu atau beberapa unit dengan tipe yang sama'}</p></div><button class="icon-btn" data-action="close-modal">${icon('x')}</button></div>
    <form id="motorForm" class="modal-body">
      <div class="field"><label>Foto Motor (opsional)</label>
        <div class="motor-photo-field">
          <div class="motor-photo-prev" id="mPhotoPrev">${photoData ? `<img src="${photoData}" alt="Preview">` : icon('bike')}</div>
          <div style="display:flex;flex-direction:column;gap:7px;flex:1">
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn-sm primary" id="mPhotoPick">${icon('upload')} Unggah Foto</button>
              <button type="button" class="btn-sm danger ${photoData ? '' : 'hidden'}" id="mPhotoClear">${icon('trash')} Hapus</button>
            </div>
            <small>Foto akan tampil di kartu armada motor Anda.</small>
          </div>
          <input type="file" id="mPhotoInput" accept="image/*" hidden>
        </div>
      </div>
      <div class="field"><label>Nama / Model Motor</label><input name="mname" required placeholder="cth. Honda Vario 125" value="${esc(v.name)}"></div>
      <div class="row-3">
        <div class="field"><label>Merk</label><select name="brand">${brands.map(b => `<option ${b === v.brand ? 'selected' : ''}>${b}</option>`).join('')}</select></div>
        <div class="field"><label>Jenis</label><select name="type">${types.map(b => `<option ${b === v.type ? 'selected' : ''}>${b}</option>`).join('')}</select></div>
        <div class="field"><label>Tahun</label><input name="year" type="number" min="1990" max="2100" value="${esc(v.year)}"></div>
      </div>
      <div class="row-2">
        <div class="field"><label>Warna</label><input name="color" placeholder="cth. Hitam Doff" value="${esc(v.color)}"></div>
        <div class="field"><label>Harga Sewa / Hari (Rp)</label><input name="ppd" type="number" min="0" step="1000" required placeholder="85000" value="${esc(v.pricePerDay)}"></div>
      </div>
      ${m ? `<div class="field"><label>Plat Nomor</label><input name="plate0" required value="${esc(v.plate)}" style="text-transform:uppercase"></div>`
        : `<div class="field"><label>Jumlah Unit</label><input name="qty" id="mQty" type="number" min="1" max="30" value="1"><small>Jika Anda punya beberapa unit tipe yang sama, isi jumlahnya lalu masukkan plat tiap unit.</small></div>
           <div id="plates" class="row-2"></div>`}
      <div class="field"><label>Warna Kartu</label><div class="swatches">${Object.keys(THEMES).map(t => `<label class="swatch" style="background:${themeGrad(t)}"><input type="radio" name="theme" value="${t}" ${t === v.theme ? 'checked' : ''}></label>`).join('')}</div></div>
      <div class="field"><label>Catatan (opsional)</label><textarea name="notes" placeholder="cth. kondisi, kelengkapan helm, dll">${esc(v.notes)}</textarea></div>
    </form>
    <div class="modal-foot"><button class="btn ghost" data-action="close-modal">Batal</button><button class="btn primary" id="motorSave">${icon('check')} Simpan</button></div>`, { size: 'md' });
  const f = $('#motorForm', md);
  const pInput = $('#mPhotoInput', md), pPrev = $('#mPhotoPrev', md), pClear = $('#mPhotoClear', md);
  $('#mPhotoPick', md).addEventListener('click', () => pInput.click());
  pClear.addEventListener('click', () => {
    photoData = '';
    pPrev.innerHTML = icon('bike');
    pClear.classList.add('hidden');
  });
  pInput.addEventListener('change', e => {
    const file = e.target.files[0]; if (!file) return;
    const img = new Image();
    img.onload = () => {
      const max = 720, sc = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      photoData = c.toDataURL('image/jpeg', 0.82);
      pPrev.innerHTML = `<img src="${photoData}" alt="Preview">`;
      pClear.classList.remove('hidden');
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => toast('Gambar tidak dapat dibaca', 'error');
    img.src = URL.createObjectURL(file);
    e.target.value = '';
  });
  const renderPlates = () => {
    const box = $('#plates', md); if (!box) return;
    const old = $$('input', box).map(i => i.value);
    const n = Math.min(30, Math.max(1, +f.elements.qty.value || 1));
    box.innerHTML = Array.from({ length: n }, (_, i) => `<div class="field"><label>Plat Nomor Unit ${i + 1}</label><input name="plate${i}" required placeholder="AB 1234 XY" value="${esc(old[i] || '')}" style="text-transform:uppercase"></div>`).join('');
  };
  if (!m) { renderPlates(); f.elements.qty.addEventListener('input', renderPlates); }
  const save = () => {
    if (!f.reportValidity()) return;
    const el = f.elements;
    const base = { name: el.mname.value.trim(), brand: el.brand.value, type: el.type.value, year: +el.year.value, color: el.color.value.trim() || '-', pricePerDay: +el.ppd.value, theme: (f.querySelector('[name=theme]:checked') || {}).value || 'charcoal', notes: el.notes.value.trim(), image: photoData };
    if (m) {
      Object.assign(m, base, { plate: el.plate0.value.trim().toUpperCase() });
      toast('Data motor diperbarui');
    } else {
      const plates = $$('#plates input', md).map(i => i.value.trim().toUpperCase());
      const dup = plates.find((p, i) => plates.indexOf(p) !== i || Store.data.motors.some(x => x.plate === p));
      if (dup) return toast(`Plat ${esc(dup)} sudah terdaftar / duplikat`, 'error');
      plates.forEach(p => Store.data.motors.push(Object.assign({ id: uid(), plate: p, maintenance: false, createdAt: new Date().toISOString() }, base)));
      toast(`${plates.length} unit motor ditambahkan`);
    }
    Store.save(); closeModal(); render();
  };
  $('#motorSave', md).addEventListener('click', save);
  f.addEventListener('submit', e => { e.preventDefault(); save(); });
}

/* ---------- Rentals page ---------- */
function renderRentals() {
  const S = Store.data, tab = App.state.rentTab;
  const active = S.rentals.filter(r => ['ongoing', 'overdue'].includes(rentalState(r))).sort((a, b) => new Date(a.end) - new Date(b.end));
  const sched = S.rentals.filter(r => rentalState(r) === 'scheduled').sort((a, b) => new Date(a.start) - new Date(b.start));
  const pending = S.rentals.filter(r => r.status !== 'cancelled' && r.paymentStatus === 'pending');
  const overdue = active.filter(r => rentalState(r) === 'overdue');
  const rows = { active, scheduled: sched, pending }[tab] || active;
  const item = r => {
    if (tab === 'active') return activeRentalItem(r);
    const pm = PAY[r.paymentMethod];
    return `<div class="list-item"><div class="li-icon" style="background:${tab === 'pending' ? 'var(--grad-dark)' : mGrad(r)}">${icon(tab === 'pending' ? pm.icon : 'calendar')}</div>
      <div class="li-main" data-action="rental-detail" data-id="${r.id}" style="cursor:pointer"><b>${esc(mName(r))}</b><span class="plate-sm">${esc(mPlate(r))}</span>
        <div class="li-sub">${esc(r.customer.name)} · ${esc(r.customer.phone)} · ${pm.label} · ${fmtDTShort(r.start)} → ${fmtDTShort(r.end)} · ${r.invoice}</div></div>
      <div class="li-side">${tab === 'pending' ? `<b>${rp(rTotal(r))}</b><button class="btn-sm success" data-action="confirm-pay" data-id="${r.id}">${icon('check')} ${r.paymentMethod === 'cash' ? 'Uang Diterima' : 'Saldo Masuk'}</button>`
        : `<span class="badge b-slate">Mulai ${relTime(r.start)}</span><div class="row"><button class="btn-sm" data-action="show-payment" data-id="${r.id}">${icon('receipt')}</button><button class="btn-sm danger" data-action="cancel-rental" data-id="${r.id}">${icon('ban')} Batal</button></div>`}</div></div>`;
  };
  return `
  <div class="grid-4">
    ${statCard('Sedang Disewa', active.length, 'bike', { variant: 'solid', sub: 'motor sedang di luar' })}
    ${statCard('Terlambat Kembali', overdue.length, 'alert', { variant: overdue.length ? 'fade' : '', sub: overdue.length ? 'kena overtime 10%/jam' : 'tidak ada keterlambatan' })}
    ${statCard('Booking Terjadwal', sched.length, 'calendar', { sub: 'akan dimulai' })}
    ${statCard('Menunggu Konfirmasi', rp(sumTotal(pending)), 'checkCircle', { variant: 'fade-soft', sub: `${pending.length} pembayaran belum dikonfirmasi` })}
  </div>
  <div class="card">
    <div class="card-head">
      ${seg('rentTab', { active: `Sedang Disewa (${active.length})`, scheduled: `Terjadwal (${sched.length})`, pending: `Perlu Konfirmasi (${pending.length})` })}
      <button class="btn primary" data-action="new-rental">${icon('plus')} Sewa Baru</button>
    </div>
    <div class="list">${rows.length ? rows.map(item).join('') : emptyState(tab === 'pending' ? 'checkCircle' : 'calendar', 'Tidak ada data', tab === 'pending' ? 'Semua pembayaran sudah dikonfirmasi oleh owner.' : 'Belum ada penyewaan pada kategori ini.', `<button class="btn primary" data-action="new-rental">${icon('plus')} Catat Sewa Baru</button>`)}</div>
  </div>`;
}

function paymentInfoHTML(method, amount, bankId) {
  const st = Store.data.settings;
  const note = `<div class="confirm-note">Semua pembayaran <b>wajib dikonfirmasi owner</b> setelah saldo/uang dipastikan masuk.</div>`;
  if (method === 'transfer') {
    if (!st.banks.length) return `<div class="pay-box warn">${icon('alert')}<span>Belum ada nomor rekening. <a href="#pengaturan" data-action="close-all">Tambahkan di Pengaturan</a>.</span></div>`;
    const banks = bankId ? st.banks.filter(b => b.id === bankId) : st.banks;
    return `<div class="pay-box"><div class="pay-amount"><span>Total yang harus ditransfer</span><b>${rp(amount)}</b></div>
      ${(banks.length ? banks : st.banks).map(b => `<div class="bank-card"><div class="bank-name">${esc(b.bank)}</div><div class="bank-num">${esc(b.number)}</div><div class="bank-holder">a.n. ${esc(b.holder)}</div><button type="button" class="btn-sm" data-action="copy" data-text="${esc(b.number.replace(/\s/g, ''))}">${icon('copy')} Salin</button></div>`).join('')}${note}</div>`;
  }
  if (method === 'qris') {
    const qr = st.qrisImage ? `<img src="${st.qrisImage}" alt="QRIS">` : demoQR(st.businessName + amount);
    return `<div class="pay-box"><div class="pay-amount"><span>Scan QRIS untuk membayar</span><b>${rp(amount)}</b></div>
      <div class="qris-frame"><div class="qris-top"><span class="qris-logo">QRIS</span><span style="font-size:10px;color:#666">GPN</span></div>${qr}
        <div class="qris-merchant">${esc(st.qrisMerchant || st.businessName)}</div><div class="qris-amt">Nominal: ${rp(amount)}</div></div>
      ${st.qrisImage ? '' : `<div class="qris-note">${icon('alert')} Ini QR contoh. Unggah QRIS asli usaha Anda di <a href="#pengaturan" data-action="close-all" style="text-decoration:underline">Pengaturan</a>.</div>`}${note}</div>`;
  }
  return `<div class="pay-box"><div class="cash-box"><div class="cash-ic">${icon('cash')}</div><div class="pay-amount"><span>Terima uang tunai sebesar</span><b>${rp(amount)}</b></div>
    <p>Pembayaran tunai membutuhkan konfirmasi owner. Status akan <b class="text-amber">Belum Dikonfirmasi</b> sampai Anda menekan tombol <b>Uang Diterima</b>.</p></div></div>`;
}

function openRentalForm(motorId) {
  const S = Store.data;
  if (!S.motors.length) { toast('Tambahkan motor terlebih dahulu', 'warn'); location.hash = 'motor'; return; }
  const now = new Date(); now.setSeconds(0, 0);
  const opts = S.motors.map(m => {
    const st = motorState(m);
    const info = st.key === 'rented' ? ` (disewa s/d ${fmtDTShort(st.rental.end)})` : st.key === 'maintenance' ? ' (perawatan)' : ' — tersedia';
    return `<option value="${m.id}" ${m.id === motorId ? 'selected' : ''} ${st.key === 'maintenance' ? 'disabled' : ''}>${esc(m.name)} • ${esc(m.plate)} • ${rp(m.pricePerDay)}/hari${info}</option>`;
  }).join('');
  const banks = S.settings.banks;
  const md = openModal(`
    <div class="modal-head"><div><h3>Catat Sewa Baru</h3><p class="muted">Input jadwal, identitas penyewa, harga & metode pembayaran</p></div><button class="icon-btn" data-action="close-modal">${icon('x')}</button></div>
    <form id="rentalForm" class="modal-body">
      <div class="form-section"><div class="fs-title">${icon('bike')} Motor & Jadwal</div>
        <div class="field"><label>Pilih Motor</label><select name="motorId" required><option value="">— Pilih motor —</option>${opts}</select></div>
        <div class="row-2">
          <div class="field"><label>Tanggal & Jam Sewa</label><input type="datetime-local" name="start" value="${toLocalInput(now)}" required></div>
          <div class="field"><label>Tanggal & Jam Kembali</label><input type="datetime-local" name="end" value="${toLocalInput(addDays(now, 1))}" required></div>
        </div>
        <div class="chips">${[1, 2, 3, 5, 7, 14, 30].map(d => `<button type="button" class="chip" data-action="rf-dur" data-days="${d}">${d === 7 ? '1 minggu' : d === 14 ? '2 minggu' : d === 30 ? '1 bulan' : d + ' hari'}</button>`).join('')}</div>
        <div id="rfAvail" class="avail"></div>
      </div>
      <div class="form-section"><div class="fs-title">${icon('user')} Identitas Penyewa</div>
        <div class="row-2">
          <div class="field"><label>Nama Lengkap</label><input name="cname" required placeholder="Sesuai KTP"></div>
          <div class="field"><label>No. HP / WhatsApp</label><input name="phone" required type="tel" placeholder="08xxxxxxxxxx"></div>
        </div>
        <div class="row-2">
          <div class="field"><label>NIK / No. Identitas</label><input name="nik" placeholder="16 digit NIK"></div>
          <div class="field"><label>Jaminan</label><select name="guarantee">${['KTP', 'SIM', 'KK', 'Kartu Mahasiswa', 'Paspor', 'STNK', 'Lainnya'].map(x => `<option>${x}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label>Alamat</label><input name="address" placeholder="Alamat asal / tempat menginap"></div>
      </div>
      <div class="form-section"><div class="fs-title">${icon('wallet')} Harga & Pembayaran</div>
        <div class="field"><label>Total Harga Sewa (Rp)</label><input type="number" name="price" min="0" step="500" required><span id="rfCalc" class="calc-line"></span></div>
        <div class="field"><label>Metode Pembayaran</label>
          <div class="pay-methods">
            <label class="pay-opt"><input type="radio" name="pm" value="transfer" checked><div><span class="pay-ic">${icon('bank')}</span><b>Transfer Bank</b><small>Rekening + konfirmasi saldo</small></div></label>
            <label class="pay-opt"><input type="radio" name="pm" value="qris"><div><span class="pay-ic">${icon('qr')}</span><b>QRIS</b><small>Kode QRIS + konfirmasi saldo</small></div></label>
            <label class="pay-opt"><input type="radio" name="pm" value="cash"><div><span class="pay-ic">${icon('cash')}</span><b>Tunai</b><small>Konfirmasi uang diterima</small></div></label>
          </div>
        </div>
        <div id="rfBank" class="field"${banks.length > 1 ? '' : ' style="display:none"'}><label>Rekening Tujuan</label><select name="bankId"><option value="">Tampilkan semua rekening</option>${banks.map(b => `<option value="${b.id}">${esc(b.bank)} — ${esc(b.number)} (${esc(b.holder)})</option>`).join('')}</select></div>
        <div id="rfPay"></div>
        <div class="field"><label>Catatan (opsional)</label><textarea name="notes" placeholder="cth. bawa 2 helm, antar ke hotel, dll"></textarea></div>
      </div>
    </form>
    <div class="modal-foot"><button class="btn ghost" data-action="close-modal">Batal</button><button class="btn primary" id="rfSave">${icon('check')} Simpan Penyewaan</button></div>`, { size: 'lg' });

  const f = $('#rentalForm', md), el = f.elements;
  let manualPrice = false;
  const pm = () => (f.querySelector('[name=pm]:checked') || {}).value;
  const update = () => {
    const m = Store.motor(el.motorId.value);
    const s = new Date(el.start.value), e = new Date(el.end.value);
    const av = $('#rfAvail', md), calc = $('#rfCalc', md);
    av.className = 'avail'; av.innerHTML = ''; calc.textContent = '';
    if (m && e > s) {
      const d = rentDays(s, e);
      if (!manualPrice) el.price.value = d * m.pricePerDay;
      calc.textContent = `${d} hari × ${rp(m.pricePerDay)} = ${rp(d * m.pricePerDay)}${manualPrice ? ' (harga diubah manual)' : ''}`;
      const c = findConflict(m.id, s, e);
      if (c) { av.classList.add('bad'); av.innerHTML = `${icon('alert')} Bentrok dengan sewa ${esc(c.customer.name)} (${fmtDTShort(c.start)} → ${fmtDTShort(c.end)})`; }
      else { av.classList.add('ok'); av.innerHTML = `${icon('checkCircle')} Motor tersedia untuk jadwal ini · durasi ${durText(e - s)}`; }
    } else if (m && e <= s) { av.classList.add('bad'); av.innerHTML = `${icon('alert')} Jam kembali harus setelah jam sewa`; }
    $('#rfBank', md).style.display = pm() === 'transfer' && banks.length > 1 ? '' : 'none';
    $('#rfPay', md).innerHTML = paymentInfoHTML(pm(), +el.price.value || 0, el.bankId.value);
  };
  el.price.addEventListener('input', () => { manualPrice = true; update(); });
  f.addEventListener('change', e => { if (e.target.name !== 'price') update(); });
  f.addEventListener('rf-update', update);
  update();

  $('#rfSave', md).addEventListener('click', () => {
    if (!f.reportValidity()) return;
    const m = Store.motor(el.motorId.value);
    const s = new Date(el.start.value), e = new Date(el.end.value);
    if (e <= s) return toast('Jam kembali harus setelah jam sewa', 'error');
    const c = findConflict(m.id, s, e);
    if (c) return toast(`Jadwal bentrok dengan sewa ${esc(c.customer.name)}`, 'error');
    const method = pm();
    const r = {
      id: uid(), invoice: Store.nextInvoice(s), motorId: m.id, motorSnap: { name: m.name, plate: m.plate },
      customer: { name: el.cname.value.trim(), phone: el.phone.value.trim(), nik: el.nik.value.trim(), guarantee: el.guarantee.value, address: el.address.value.trim() },
      start: s.toISOString(), end: e.toISOString(), price: +el.price.value, lateFee: 0,
      paymentMethod: method, bankId: method === 'transfer' ? el.bankId.value : '',
      paymentStatus: 'pending', paidAt: null,
      status: 'active', returnedAt: null, notes: el.notes.value.trim(), createdAt: new Date().toISOString(), extensions: [],
    };
    Store.data.rentals.push(r);
    Store.save();
    closeModal();
    render();
    toast(`Penyewaan ${r.invoice} tersimpan`);
    openPaymentModal(r.id, true);
  });
}

function openPaymentModal(id, fresh = false) {
  const r = Store.rental(id); if (!r) return;
  const pending = r.paymentStatus === 'pending';
  const btnLabel = r.paymentMethod === 'cash' ? 'Uang Sudah Diterima' : 'Saldo Sudah Masuk';
  openModal(`
    <div class="modal-head"><div><h3>${fresh ? 'Proses Pembayaran' : 'Info Pembayaran'}</h3><p class="muted">${r.invoice} · ${esc(r.customer.name)} · ${esc(mName(r))}</p></div><button class="icon-btn" data-action="close-modal">${icon('x')}</button></div>
    <div class="modal-body">
      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">${methodTag(r.paymentMethod)}${payBadge(r)}</div>
      ${paymentInfoHTML(r.paymentMethod, rTotal(r), r.bankId)}
    </div>
    <div class="modal-foot">
      ${pending ? `<button class="btn ghost" data-action="close-modal">Konfirmasi Nanti</button><button class="btn success" data-action="confirm-pay" data-id="${r.id}" data-noask="1">${icon('check')} ${btnLabel}</button>`
        : `<button class="btn primary" data-action="close-modal">${icon('check')} Selesai</button>`}
    </div>`, { size: 'md' });
}

function openRentalDetail(id) {
  const r = Store.rental(id); if (!r) return;
  const st = rentalState(r), m = motorOf(r), ot = calcOvertime(r);
  const days = rentDays(r.start, r.end);
  const bank = r.bankId ? Store.data.settings.banks.find(b => b.id === r.bankId) : null;
  const tl = [
    `<div class="tl-item"><b>Dicatat</b><span>${fmtDT(r.createdAt)}</span></div>`,
    `<div class="tl-item"><b>Mulai sewa</b><span>${fmtDT(r.start)}</span></div>`,
    ...(r.extensions || []).map(x => `<div class="tl-item"><b>Diperpanjang +${rp(x.extra)}</b><span>${fmtDT(x.from)} → ${fmtDT(x.to)}</span></div>`),
    `<div class="tl-item ${st === 'overdue' ? 'bad' : ''}"><b>Jadwal kembali</b><span>${fmtDT(r.end)}</span></div>`,
    r.paidAt ? `<div class="tl-item ok"><b>Pembayaran dikonfirmasi (${PAY[r.paymentMethod].label})</b><span>${fmtDT(r.paidAt)}</span></div>` : '',
    r.returnedAt ? `<div class="tl-item ok"><b>Motor dikembalikan</b><span>${fmtDT(r.returnedAt)}</span></div>` : '',
    r.status === 'cancelled' ? `<div class="tl-item bad"><b>Dibatalkan</b><span>${r.cancelledAt ? fmtDT(r.cancelledAt) : ''}</span></div>` : '',
  ].join('');
  const live = isLive(r);
  openModal(`
    <div class="modal-head"><div><h3>Detail Penyewaan</h3><p class="muted">${r.invoice}</p></div><button class="icon-btn" data-action="close-modal">${icon('x')}</button></div>
    <div class="modal-body">
      <div class="detail-hero card fade" style="box-shadow:none">
        <div class="li-icon" style="background:rgba(255,255,255,.15)">${icon('bike')}</div>
        <div><b style="font-size:16px">${esc(mName(r))}</b><span class="plate-sm" style="background:rgba(255,255,255,.2);color:#fff;border-color:rgba(255,255,255,.25)">${esc(mPlate(r))}</span><div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">${stateBadge(r)}${payBadge(r)}</div></div>
        <div class="detail-total"><span class="sm" style="opacity:.8">Total</span><b>${rp(rTotal(r))}</b></div>
      </div>
      <div class="section-title">Penyewa</div>
      <div class="detail-grid">
        <div class="detail-item"><span>Nama</span><b>${esc(r.customer.name)}</b></div>
        <div class="detail-item"><span>No. HP</span><b>${esc(r.customer.phone || '-')}</b></div>
        <div class="detail-item"><span>NIK / Identitas</span><b>${esc(r.customer.nik || '-')}</b></div>
        <div class="detail-item"><span>Jaminan</span><b>${esc(r.customer.guarantee || '-')}</b></div>
        <div class="detail-item full"><span>Alamat</span><b>${esc(r.customer.address || '-')}</b></div>
      </div>
      <div class="section-title">Sewa & Pembayaran</div>
      <div class="detail-grid">
        <div class="detail-item"><span>Mulai</span><b>${fmtDT(r.start)}</b></div>
        <div class="detail-item"><span>Kembali</span><b>${fmtDT(r.end)}</b></div>
        <div class="detail-item"><span>Durasi</span><b>${days} hari (${durText(new Date(r.end) - new Date(r.start))})</b></div>
        <div class="detail-item"><span>Harga sewa</span><b>${rp(r.price)}${m ? ` <small class="muted">(${rp(m.pricePerDay)}/hari)</small>` : ''}</b></div>
        ${r.lateFee ? `<div class="detail-item"><span>Denda / Overtime</span><b class="text-rose">${rp(r.lateFee)}</b></div>` : ''}
        ${ot.hours > 0 ? `<div class="detail-item full"><span>Estimasi Overtime Berjalan (10%/jam)</span><b class="text-rose">${ot.hours} jam × ${rp(ot.rate)}/jam = ${rp(ot.fee)}</b></div>` : ''}
        <div class="detail-item"><span>Metode</span><b>${PAY[r.paymentMethod].label}${bank ? ` — ${esc(bank.bank)} ${esc(bank.number)}` : ''}</b></div>
        ${r.notes ? `<div class="detail-item full"><span>Catatan</span><b>${esc(r.notes)}</b></div>` : ''}
      </div>
      <div class="section-title">Timeline</div>
      <div class="timeline">${tl}</div>
    </div>
    <div class="modal-foot">
      ${r.status !== 'cancelled' && r.paymentStatus === 'pending' ? `<button class="btn success" data-action="confirm-pay" data-id="${r.id}">${icon('check')} ${r.paymentMethod === 'cash' ? 'Uang Diterima' : 'Saldo Masuk'}</button>` : ''}
      ${live && st !== 'scheduled' ? `<button class="btn primary" data-action="return" data-id="${r.id}">${icon('undo')} Motor Kembali</button>` : ''}
      ${live ? `<button class="btn ghost" data-action="extend" data-id="${r.id}">${icon('timerPlus')} Perpanjang</button>` : ''}
      <button class="btn ghost" data-action="show-payment" data-id="${r.id}">${icon('receipt')} Pembayaran</button>
      ${live ? `<button class="btn ghost" data-action="cancel-rental" data-id="${r.id}">${icon('ban')} Batalkan</button>` : ''}
      <button class="btn ghost" data-action="del-rental" data-id="${r.id}" style="color:#be123c">${icon('trash')}</button>
    </div>`, { size: 'md' });
}

function openReturnModal(id) {
  const r = Store.rental(id); if (!r) return;
  const ot = calcOvertime(r);
  const late = Date.now() - new Date(r.end);
  const md = openModal(`
    <div class="modal-head"><div><h3>Motor Dikembalikan</h3><p class="muted">${esc(mName(r))} · ${esc(mPlate(r))} · ${esc(r.customer.name)}</p></div><button class="icon-btn" data-action="close-modal">${icon('x')}</button></div>
    <div class="modal-body">
      <div class="detail-grid">
        <div class="detail-item"><span>Jadwal kembali</span><b>${fmtDT(r.end)}</b></div>
        <div class="detail-item"><span>Status</span><b class="${late > 0 ? 'text-rose' : 'text-emerald'}">${late > 0 ? 'Terlambat ' + durText(late) : 'Tepat waktu / lebih awal'}</b></div>
      </div>
      ${ot.hours > 0 ? `<div class="pay-box warn" style="flex-direction:column;align-items:flex-start;gap:4px">
        <b>${icon('alert')} Overtime Otomatis (10% / jam)</b>
        <span>Telat ${ot.hours} jam × ${rp(ot.rate)}/jam (10% dari ${rp(ot.daily)}/hari) = <b>${rp(ot.fee)}</b></span>
      </div>` : ''}
      <div class="field"><label>Biaya Overtime / Denda (Rp)</label><input id="lateFee" type="number" min="0" step="1000" value="${ot.fee}">
        <small>${ot.hours > 0 ? `Terisi otomatis sesuai aturan 10% per jam. <a href="#" id="useSuggest" class="text-dark" style="text-decoration:underline;font-weight:700">Reset ke ${rp(ot.fee)}</a>` : 'Isi jika ada denda / biaya tambahan (kerusakan, bensin, dll).'}</small></div>
      ${r.paymentStatus === 'pending' ? `<div class="pay-box warn">${icon('alert')}<span>Pembayaran ${PAY[r.paymentMethod].label} (${rp(rTotal(r))}) belum dikonfirmasi masuk.</span></div>` : ''}
    </div>
    <div class="modal-foot"><button class="btn ghost" data-action="close-modal">Batal</button><button class="btn success" id="doReturn">${icon('check')} Konfirmasi Motor Kembali</button></div>`, { size: 'md' });
  const us = $('#useSuggest', md);
  if (us) us.addEventListener('click', e => { e.preventDefault(); $('#lateFee', md).value = ot.fee; });
  $('#doReturn', md).addEventListener('click', () => {
    r.lateFee = Math.max(0, +$('#lateFee', md).value || 0);
    r.status = 'returned';
    r.returnedAt = new Date().toISOString();
    Store.save(); closeAllModals(); render();
    toast(`${esc(mName(r))} telah kembali & tersedia lagi`);
  });
}

function openExtendModal(id) {
  const r = Store.rental(id); if (!r) return;
  const m = motorOf(r);
  const md = openModal(`
    <div class="modal-head"><div><h3>Perpanjang Sewa</h3><p class="muted">${esc(mName(r))} · ${esc(r.customer.name)} · kembali saat ini ${fmtDT(r.end)}</p></div><button class="icon-btn" data-action="close-modal">${icon('x')}</button></div>
    <div class="modal-body">
      <div class="field"><label>Jadwal Kembali Baru</label><input id="exEnd" type="datetime-local" value="${toLocalInput(addDays(r.end, 1))}"></div>
      <div class="chips">${[1, 2, 3, 7].map(d => `<button type="button" class="chip" data-ex="${d}">+${d} hari</button>`).join('')}</div>
      <div class="field"><label>Biaya Tambahan (Rp)</label><input id="exCost" type="number" min="0" step="500"><span id="exInfo" class="calc-line"></span></div>
      <div id="exAvail" class="avail"></div>
    </div>
    <div class="modal-foot"><button class="btn ghost" data-action="close-modal">Batal</button><button class="btn primary" id="doExtend">${icon('check')} Simpan Perpanjangan</button></div>`, { size: 'md' });
  let manual = false;
  const upd = () => {
    const ne = new Date($('#exEnd', md).value);
    const av = $('#exAvail', md); av.className = 'avail'; av.innerHTML = '';
    if (!(ne > new Date(r.end))) { av.classList.add('bad'); av.innerHTML = `${icon('alert')} Jadwal baru harus setelah ${fmtDT(r.end)}`; return; }
    const addD = rentDays(r.start, ne) - rentDays(r.start, r.end);
    if (!manual && m) $('#exCost', md).value = Math.max(0, addD) * m.pricePerDay;
    $('#exInfo', md).textContent = m ? `+${addD} hari × ${rp(m.pricePerDay)}` : '';
    const c = findConflict(r.motorId, new Date(r.end), ne, r.id);
    if (c) { av.classList.add('bad'); av.innerHTML = `${icon('alert')} Bentrok dengan booking ${esc(c.customer.name)} (${fmtDTShort(c.start)})`; }
  };
  $('#exEnd', md).addEventListener('change', upd);
  $('#exCost', md).addEventListener('input', () => (manual = true));
  md.addEventListener('click', e => { const b = e.target.closest('[data-ex]'); if (b) { $('#exEnd', md).value = toLocalInput(addDays(r.end, +b.dataset.ex)); upd(); } });
  upd();
  $('#doExtend', md).addEventListener('click', () => {
    const ne = new Date($('#exEnd', md).value);
    if (!(ne > new Date(r.end))) return toast('Jadwal baru tidak valid', 'error');
    if (findConflict(r.motorId, new Date(r.end), ne, r.id)) return toast('Jadwal bentrok dengan booking lain', 'error');
    const extra = Math.max(0, +$('#exCost', md).value || 0);
    r.extensions = r.extensions || [];
    r.extensions.push({ from: r.end, to: ne.toISOString(), extra, at: new Date().toISOString() });
    r.end = ne.toISOString();
    r.price += extra;
    Store.save(); closeAllModals(); render();
    toast(`Sewa diperpanjang hingga ${fmtDT(ne)}`);
  });
}

/* ---------- History ---------- */
function histRange() {
  const st = App.state;
  if (st.histDate) { const d = startOfDay(new Date(st.histDate + 'T00:00')); return [+d, +addDays(d, 1)]; }
  return periodRange(st.histPeriod);
}
function renderHistory() {
  const S = Store.data, st = App.state;
  const range = histRange();
  const q = st.histSearch.toLowerCase();
  const rows = S.rentals.filter(r => inRange(r, range)
    && (st.histStatus === 'all' || rentalState(r) === st.histStatus || (st.histStatus === 'unpaid' && r.paymentStatus === 'pending' && r.status !== 'cancelled'))
    && (st.histMethod === 'all' || r.paymentMethod === st.histMethod)
    && (!q || `${r.invoice} ${r.customer.name} ${r.customer.phone} ${r.customer.nik} ${mName(r)} ${mPlate(r)}`.toLowerCase().includes(q)))
    .sort((a, b) => new Date(b.start) - new Date(a.start));
  const valid = rows.filter(r => r.status !== 'cancelled');
  const label = st.histDate ? fmtDate(st.histDate + 'T00:00') : PERIODS[st.histPeriod];
  return `
  <div class="card">
    <div class="toolbar">
      <div class="seg">${Object.entries({ today: 'Hari Ini', week: '7 Hari', month: '30 Hari', quarter: '3 Bulan', all: 'Semua' }).map(([v, l]) => `<button class="${!st.histDate && st.histPeriod === v ? 'active' : ''}" data-action="hist-period" data-val="${v}">${l}</button>`).join('')}</div>
      <input type="date" id="histDate" data-bind="histDate" value="${st.histDate}" style="width:auto" title="Lihat tanggal tertentu">
      <div class="spacer"></div>
      <select data-bind="histStatus" style="width:auto">${Object.entries({ all: 'Semua status', ongoing: 'Sedang disewa', overdue: 'Terlambat', scheduled: 'Dijadwalkan', returned: 'Selesai', cancelled: 'Dibatalkan', unpaid: 'Belum dikonfirmasi' }).map(([v, l]) => `<option value="${v}" ${st.histStatus === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select data-bind="histMethod" style="width:auto">${Object.entries({ all: 'Semua metode', transfer: 'Transfer', qris: 'QRIS', cash: 'Tunai' }).map(([v, l]) => `<option value="${v}" ${st.histMethod === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <div class="search">${icon('search')}<input id="histSearch" data-bind="histSearch" placeholder="Cari invoice, penyewa, plat…" value="${esc(st.histSearch)}"></div>
    </div>
  </div>
  <div class="summary">
    <div class="sum-chip"><span>Periode</span><b>${label}</b></div>
    <div class="sum-chip"><span>Jumlah transaksi</span><b>${valid.length}</b></div>
    <div class="sum-chip"><span>Total hari sewa</span><b>${valid.reduce((s, r) => s + rentDays(r.start, r.end), 0)} hari</b></div>
    <div class="sum-chip"><span>Nilai lunas</span><b class="text-emerald">${rp(sumTotal(paidOf(valid)))}</b></div>
    <div class="sum-chip"><span>Belum dikonfirmasi</span><b class="text-amber">${rp(sumTotal(valid.filter(r => r.paymentStatus === 'pending')))}</b></div>
  </div>
  <div class="card">
    <div class="card-head"><div><h3>${icon('history')} Riwayat Penyewaan</h3><p>${rows.length} data · klik baris untuk detail lengkap</p></div><button class="btn-sm" data-action="export-csv">${icon('download')} Ekspor CSV</button></div>
    ${rows.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Invoice</th><th>Motor</th><th>Penyewa</th><th>Mulai</th><th>Kembali</th><th>Durasi</th><th class="num">Total</th><th>Metode</th><th>Pembayaran</th><th>Status</th></tr></thead>
      <tbody>${rows.map(r => `<tr data-action="rental-detail" data-id="${r.id}">
        <td><div class="cell-title">${r.invoice}</div><div class="cell-sub">${fmtDTShort(r.createdAt)}</div></td>
        <td><div class="cell-title">${esc(mName(r))}</div><div class="cell-sub">${esc(mPlate(r))}</div></td>
        <td><div class="cell-title">${esc(r.customer.name)}</div><div class="cell-sub">${esc(r.customer.phone)}</div></td>
        <td>${fmtDTShort(r.start)}</td>
        <td>${fmtDTShort(r.end)}${r.returnedAt ? `<div class="cell-sub">kembali ${fmtDTShort(r.returnedAt)}</div>` : ''}</td>
        <td>${rentDays(r.start, r.end)} hari</td>
        <td class="num"><b>${rp(rTotal(r))}</b>${r.lateFee ? `<div class="cell-sub text-rose">+denda ${rpShort(r.lateFee)}</div>` : ''}</td>
        <td>${methodTag(r.paymentMethod)}</td><td>${payBadge(r)}</td><td>${stateBadge(r)}</td></tr>`).join('')}</tbody>
    </table></div>` : emptyState('history', 'Belum ada riwayat', 'Tidak ada penyewaan pada periode / filter ini.')}
  </div>`;
}

/* ---------- Cashflow ---------- */
function renderCashflow() {
  const S = Store.data, key = App.state.cfPeriod;
  const range = periodRange(key);
  const len = range[1] - range[0];
  const prev = [range[0] - len, range[0]];
  const rs = S.rentals.filter(r => r.status !== 'cancelled' && inRange(r, range));
  const paid = paidOf(rs), pend = rs.filter(r => r.paymentStatus === 'pending');
  const revenue = sumTotal(paid), prevRev = sumTotal(paidOf(S.rentals.filter(r => inRange(r, prev))));
  const lateFees = paid.reduce((s, r) => s + (r.lateFee || 0), 0);
  const days = rs.reduce((s, r) => s + rentDays(r.start, r.end), 0);
  const bs = buckets(key);
  const series = bs.map(b => paid.filter(r => inRange(r, [b.a, b.b])));
  const vals = series.map(sumTotal);
  const byMethod = Object.keys(PAY).map(k => ({ key: k, label: PAY[k].label, color: PAY[k].color, value: sumTotal(paid.filter(r => r.paymentMethod === k)), count: paid.filter(r => r.paymentMethod === k).length }));
  const best = vals.reduce((bi, v, i) => (v > vals[bi] ? i : bi), 0);
  const unitLabel = key === 'today' ? 'jam' : key === 'quarter' ? 'minggu' : 'hari';
  const rowsTbl = bs.map((b, i) => ({ b, list: series[i] })).filter(x => x.list.length).reverse();
  return `
  <div class="toolbar">${seg('cfPeriod', { today: 'Hari Ini', week: '7 Hari', month: '30 Hari', quarter: '3 Bulan' })}<div class="spacer"></div>
    <span class="muted sm">${fmtDate(range[0])} – ${fmtDate(range[1] - 1)}</span></div>
  <div class="grid-4">
    ${statCard('Omset Diterima', rp(revenue), 'wallet', { variant: 'solid', sub: `${trendBadge(revenue, prevRev)} vs periode sebelumnya (${rpShort(prevRev)})` })}
    ${statCard('Menunggu Konfirmasi', rp(sumTotal(pend)), 'checkCircle', { variant: 'fade-soft', sub: `${pend.length} pembayaran belum dikonfirmasi` })}
    ${statCard('Jumlah Transaksi', paid.length, 'receipt', { sub: `${days} hari sewa · overtime/denda ${rpShort(lateFees)}` })}
    ${statCard('Rata-rata / Transaksi', rp(paid.length ? revenue / paid.length : 0), 'coins', { sub: `Puncak: ${vals[best] ? bs[best].long + ' (' + rpShort(vals[best]) + ')' : '-'}` })}
  </div>
  <div class="grid-21">
    <div class="card"><div class="card-head"><div><h3>${icon('trendUp')} Grafik Omset per ${unitLabel}</h3><p>Hanya pembayaran yang sudah lunas</p></div></div>
      ${barChart(bs.map(b => b.label), vals, { extra: series.map(l => l.length + ' transaksi') })}</div>
    <div class="card"><div class="card-head"><div><h3>${icon('wallet')} Metode Pembayaran</h3><p>Komposisi omset</p></div></div>
      ${donutChart(byMethod, 'Total', rpShort(revenue))}
      <div class="legend">${byMethod.map(x => `<div class="legend-row"><i style="background:${x.color}"></i>${x.label}<span class="muted sm">(${x.count})</span><b>${rp(x.value)}</b><small>${revenue ? Math.round((x.value / revenue) * 100) : 0}%</small></div>`).join('')}</div>
    </div>
  </div>
  <div class="card"><div class="card-head"><div><h3>${icon('receipt')} Rincian Cashflow per ${unitLabel}</h3><p>Pemasukan berdasarkan tanggal mulai sewa</p></div></div>
    ${rowsTbl.length ? `<div class="table-wrap"><table><thead><tr><th>Periode</th><th class="num">Transaksi</th><th class="num">Tunai</th><th class="num">Transfer</th><th class="num">QRIS</th><th class="num">Total</th></tr></thead>
    <tbody>${rowsTbl.map(({ b, list }) => `<tr style="cursor:default"><td><b>${b.long}</b></td><td class="num">${list.length}</td>${['cash', 'transfer', 'qris'].map(k => `<td class="num">${rp(sumTotal(list.filter(r => r.paymentMethod === k)))}</td>`).join('')}<td class="num"><b class="text-emerald">${rp(sumTotal(list))}</b></td></tr>`).join('')}</tbody>
    <tfoot><tr><td>Total</td><td class="num">${paid.length}</td>${['cash', 'transfer', 'qris'].map(k => `<td class="num">${rp(byMethod.find(x => x.key === k).value)}</td>`).join('')}<td class="num text-emerald">${rp(revenue)}</td></tr></tfoot></table></div>`
      : emptyState('wallet', 'Belum ada pemasukan', 'Tidak ada transaksi lunas pada periode ini.')}
  </div>`;
}

/* ---------- Leaderboard ---------- */
function renderLeaderboard() {
  const key = App.state.lbPeriod;
  const data = leaderboard(periodRange(key));
  if (!data.length) return `<div class="card">${emptyState('trophy', 'Belum ada data', 'Tambahkan motor dan catat penyewaan untuk melihat leaderboard.')}</div>`;
  const byCount = [...data].sort((a, b) => b.count - a.count || b.days - a.days);
  const byRev = [...data].sort((a, b) => b.revenue - a.revenue);
  const board = (list, valFn, subFn, ic, title, desc) => {
    const max = Math.max(1, ...list.map(x => valFn(x).raw));
    const p = [list[1], list[0], list[2]];
    return `<div class="card"><div class="card-head"><div><h3>${icon(ic)} ${title}</h3><p>${desc}</p></div></div>
      <div class="podium">${p.map((x, i) => x ? `<div class="pod p${[2, 1, 3][i]}"><div class="medal">${[2, 1, 3][i]}</div><b>${esc(x.m.name)}</b><div class="pod-plate">${esc(x.m.plate)}</div><div class="pod-val">${valFn(x).text}</div><div class="muted sm">${subFn(x)}</div></div>` : '<div></div>').join('')}</div>
      <div class="list">${list.slice(3).map((x, i) => `<div class="rank-row"><div class="rank-num">${i + 4}</div><div><b class="sm">${esc(x.m.name)}</b><span class="plate-sm">${esc(x.m.plate)}</span><div class="progress"><span style="width:${(valFn(x).raw / max) * 100}%"></span></div></div><div class="rank-val">${valFn(x).text}<small>${subFn(x)}</small></div></div>`).join('')}</div></div>`;
  };
  const totalCount = data.reduce((s, x) => s + x.count, 0), totalRev = data.reduce((s, x) => s + x.revenue, 0);
  const idle = data.filter(x => x.count === 0);
  return `
  <div class="toolbar">${seg('lbPeriod', { week: '7 Hari', month: '30 Hari', quarter: '3 Bulan', all: 'Semua' })}</div>
  <div class="grid-3">
    ${statCard('Paling Sering Disewa', esc(byCount[0].m.name), 'flame', { variant: 'fade', sub: `${byCount[0].count}x sewa · ${byCount[0].days} hari` })}
    ${statCard('Penghasil Terbesar', esc(byRev[0].m.name), 'trophy', { variant: 'solid', sub: `${rp(byRev[0].revenue)} · ${totalRev ? Math.round((byRev[0].revenue / totalRev) * 100) : 0}% dari omset` })}
    ${statCard('Total Penyewaan', `${totalCount}x`, 'bike', { sub: idle.length ? `<span class="badge b-amber">${idle.length} motor belum pernah keluar</span>` : `<span class="badge b-emerald">Semua motor produktif</span>` })}
  </div>
  <div class="grid-2">
    ${board(byCount, x => ({ raw: x.count, text: `${x.count}x` }), x => `${x.days} hari · ${rpShort(x.revenue)}`, 'flame', 'Paling Sering Keluar', 'Berdasarkan jumlah transaksi sewa')}
    ${board(byRev, x => ({ raw: x.revenue, text: rpShort(x.revenue) }), x => `${x.count}x sewa · ${x.days} hari`, 'coins', 'Paling Menghasilkan Uang', 'Berdasarkan omset lunas')}
  </div>`;
}

/* ---------- Settings ---------- */
function renderSettings() {
  const st = Store.data.settings;
  const size = new Blob([localStorage.getItem(DB_KEY) || '']).size;
  return `
  <div class="grid-2">
    <div class="card"><div class="card-head"><div><h3>${icon('store')} Profil Usaha</h3><p>Ditampilkan di dashboard & QRIS</p></div></div>
      <form id="profileForm" style="display:flex;flex-direction:column;gap:14px">
        <div class="field"><label>Nama Usaha</label><input name="biz" value="${esc(st.businessName)}"></div>
        <div class="field"><label>Nama Owner</label><input name="owner" value="${esc(st.ownerName)}"></div>
        <button class="btn primary" type="submit" style="align-self:flex-start">${icon('check')} Simpan Profil</button>
      </form></div>
    <div class="card"><div class="card-head"><div><h3>${icon('qr')} QRIS Usaha</h3><p>Otomatis tampil saat penyewa memilih QRIS</p></div></div>
      <div class="setting-row" style="align-items:flex-start">
        <div class="qris-preview ${st.qrisImage ? '' : 'empty-q'}">${st.qrisImage ? `<img src="${st.qrisImage}" alt="QRIS">` : icon('qr')}</div>
        <div style="display:flex;flex-direction:column;gap:10px;flex:1">
          <div class="field"><label>Nama Merchant</label><input id="qrisMerchant" value="${esc(st.qrisMerchant)}" placeholder="Nama di QRIS"></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn-sm primary" data-action="qris-upload">${icon('upload')} Unggah Gambar QRIS</button>${st.qrisImage ? `<button class="btn-sm danger" data-action="qris-remove">${icon('trash')} Hapus</button>` : ''}</div>
          <small class="muted">Unggah foto/screenshot QRIS statis dari bank atau e-wallet Anda.</small>
        </div>
      </div></div>
  </div>
  <div class="card"><div class="card-head"><div><h3>${icon('bank')} Rekening Bank</h3><p>Otomatis tampil saat penyewa memilih transfer</p></div></div>
    <div class="grid-3" style="margin-bottom:18px">${st.banks.map(b => `<div class="bank-card"><div class="bank-name">${esc(b.bank)}</div><div class="bank-num" style="font-size:18px">${esc(b.number)}</div><div class="bank-holder">a.n. ${esc(b.holder)}</div><button class="btn-sm" data-action="del-bank" data-id="${b.id}">${icon('trash')}</button></div>`).join('') || `<div class="muted sm">Belum ada rekening.</div>`}</div>
    <form id="bankForm" class="bank-form">
      <div class="field"><label>Bank / E-wallet</label><input name="bank" required placeholder="BCA"></div>
      <div class="field"><label>Nomor Rekening</label><input name="number" required placeholder="1234567890"></div>
      <div class="field"><label>Atas Nama</label><input name="holder" required placeholder="Nama pemilik"></div>
      <button class="btn primary" type="submit">${icon('plus')} Tambah</button>
    </form></div>
  <div class="card"><div class="card-head"><div><h3>${icon('database')} Data & Backup</h3><p>Data tersimpan di browser ini (${(size / 1024).toFixed(1)} KB). Lakukan backup berkala.</p></div></div>
    <div style="display:flex;gap:10px;flex-wrap:wrap">
      <button class="btn ghost" data-action="export">${icon('download')} Backup (Ekspor JSON)</button>
      <button class="btn ghost" data-action="import">${icon('upload')} Pulihkan (Impor JSON)</button>
      <button class="btn ghost" data-action="load-demo">${icon('sparkles')} Muat Data Demo</button>
      <button class="btn danger" data-action="reset-data">${icon('trash')} Hapus Semua Data</button>
    </div></div>`;
}

/* =========================================================
   Router & render
   ========================================================= */
function render(focusId) {
  const p = PAGES[App.route];
  $('#pageTitle').textContent = p.title;
  $('#pageSub').textContent = p.sub;
  $$('.nav-item, .bnav-item').forEach(a => a.classList.toggle('active', a.dataset.route === App.route));
  const view = $('#view');
  const caret = focusId && document.activeElement && document.activeElement.selectionStart;
  view.innerHTML = p.render();
  if (focusId) {
    const el = document.getElementById(focusId);
    if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch (e) { /* noop */ } }
  }
  bindPage();
  updateChrome();
}
function navigate() {
  const r = location.hash.slice(1) || 'dashboard';
  App.route = PAGES[r] ? r : 'dashboard';
  document.body.classList.remove('nav-open');
  closeAllModals();
  const view = $('#view');
  view.classList.remove('fade-in'); void view.offsetWidth; view.classList.add('fade-in');
  render();
  window.scrollTo({ top: 0 });
}
function updateChrome() {
  const S = Store.data;
  const overdue = S.rentals.filter(r => rentalState(r) === 'overdue').length;
  const pending = S.rentals.filter(r => r.status !== 'cancelled' && r.paymentStatus === 'pending').length;
  const n = overdue + pending || '';
  $('#badgeSewa').textContent = n;
  $('#bellDot').textContent = n;
  const bn = $('#bnavDot');
  if (bn) bn.textContent = n ? '•' : '';
  $('#brandName').textContent = S.settings.businessName || 'MotoRent';
  $('#ownerName').textContent = S.settings.ownerName || 'Owner';
  $('#ownerAvatar').textContent = (S.settings.ownerName || 'O').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  document.title = `${S.settings.businessName || 'MotoRent'} — Owner Panel`;
}
function bindPage() {
  const pf = $('#profileForm');
  if (pf) pf.addEventListener('submit', e => {
    e.preventDefault();
    Store.data.settings.businessName = pf.elements.biz.value.trim() || 'MotoRent';
    Store.data.settings.ownerName = pf.elements.owner.value.trim() || 'Owner';
    Store.save(); render(); toast('Profil disimpan');
  });
  const bf = $('#bankForm');
  if (bf) bf.addEventListener('submit', e => {
    e.preventDefault();
    Store.data.settings.banks.push({ id: uid(), bank: bf.elements.bank.value.trim(), number: bf.elements.number.value.trim(), holder: bf.elements.holder.value.trim() });
    Store.save(); render(); toast('Rekening ditambahkan');
  });
  const qm = $('#qrisMerchant');
  if (qm) qm.addEventListener('change', () => { Store.data.settings.qrisMerchant = qm.value.trim(); Store.save(); toast('Nama merchant disimpan'); });
}

/* =========================================================
   Actions (event delegation)
   ========================================================= */
const actions = {
  'set': d => { App.state[d.key] = d.val; render(); },
  'hist-period': d => { App.state.histPeriod = d.val; App.state.histDate = ''; render(); },
  'toggle-sidebar': () => document.body.classList.toggle('nav-open'),
  'close-modal': () => closeModal(),
  'close-all': () => closeAllModals(),
  'add-motor': () => openMotorForm(),
  'edit-motor': d => openMotorForm(d.id),
  'del-motor': async d => {
    const m = Store.motor(d.id);
    const live = Store.data.rentals.filter(r => r.motorId === d.id && isLive(r)).length;
    if (live) return toast('Motor masih memiliki sewa aktif/terjadwal. Selesaikan dulu.', 'error');
    if (await confirmDialog({ title: 'Hapus motor?', msg: `<b>${esc(m.name)} (${esc(m.plate)})</b> akan dihapus dari armada. Riwayat sewanya tetap tersimpan.`, ok: 'Hapus', type: 'danger', ic: 'trash' })) {
      Store.data.motors = Store.data.motors.filter(x => x.id !== d.id); Store.save(); render(); toast('Motor dihapus');
    }
  },
  'toggle-maint': d => {
    const m = Store.motor(d.id);
    m.maintenance = !m.maintenance;
    Store.save(); render();
    toast(m.maintenance ? `${esc(m.name)} ditandai sedang perawatan` : `${esc(m.name)} siap disewa kembali`, m.maintenance ? 'warn' : 'success');
  },
  'new-rental': d => openRentalForm(d.id),
  'rf-dur': d => {
    const f = $('#rentalForm'); if (!f) return;
    const s = new Date(f.elements.start.value);
    if (isNaN(s)) return;
    f.elements.end.value = toLocalInput(addDays(s, +d.days));
    f.dispatchEvent(new Event('rf-update'));
  },
  'rental-detail': d => openRentalDetail(d.id),
  'show-payment': d => openPaymentModal(d.id),
  'return': d => openReturnModal(d.id),
  'extend': d => openExtendModal(d.id),
  'confirm-pay': async d => {
    const r = Store.rental(d.id);
    const isCash = r.paymentMethod === 'cash';
    const label = PAY[r.paymentMethod].label;
    const ok = d.noask || await confirmDialog({
      title: isCash ? 'Konfirmasi uang tunai diterima?' : `Konfirmasi saldo ${label} masuk?`,
      msg: `Pastikan Anda sudah memeriksa dan menerima pembayaran ${label} sebesar <b>${rp(rTotal(r))}</b> dari <b>${esc(r.customer.name)}</b> (${r.invoice}).`,
      ok: isCash ? 'Ya, uang sudah diterima' : 'Ya, saldo sudah masuk',
      type: 'success', ic: PAY[r.paymentMethod].icon,
    });
    if (!ok) return;
    r.paymentStatus = 'paid'; r.paidAt = new Date().toISOString();
    Store.save(); closeAllModals(); render();
    toast(`Pembayaran ${r.invoice} (${label}) dikonfirmasi lunas`);
  },
  'confirm-cash': d => actions['confirm-pay'](d),
  'cancel-rental': async d => {
    const r = Store.rental(d.id);
    if (await confirmDialog({ title: 'Batalkan penyewaan?', msg: `Sewa <b>${esc(r.customer.name)}</b> untuk ${esc(mName(r))} akan dibatalkan dan tidak dihitung sebagai omset.`, ok: 'Batalkan sewa', type: 'danger', ic: 'ban' })) {
      r.status = 'cancelled'; r.cancelledAt = new Date().toISOString(); Store.save(); closeAllModals(); render(); toast('Penyewaan dibatalkan', 'warn');
    }
  },
  'del-rental': async d => {
    const r = Store.rental(d.id);
    if (await confirmDialog({ title: 'Hapus data sewa?', msg: `Data ${r.invoice} akan dihapus permanen dari riwayat dan laporan.`, ok: 'Hapus permanen', type: 'danger', ic: 'trash' })) {
      Store.data.rentals = Store.data.rentals.filter(x => x.id !== d.id); Store.save(); closeAllModals(); render(); toast('Data sewa dihapus');
    }
  },
  'copy': d => {
    const done = () => toast(`Nomor ${esc(d.text)} disalin`, 'info');
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(d.text).then(done, () => fallbackCopy(d.text, done));
    else fallbackCopy(d.text, done);
  },
  'load-demo': async () => {
    if (Store.data.motors.length && !(await confirmDialog({ title: 'Muat data demo?', msg: 'Data Anda saat ini akan <b>diganti</b> dengan data contoh (8 motor & ±3 bulan riwayat). Backup dulu jika perlu.', ok: 'Ganti dengan demo', type: 'danger', ic: 'sparkles' }))) return;
    seedDemo(); render(); toast('Data demo berhasil dimuat');
  },
  'reset-data': async () => {
    if (await confirmDialog({ title: 'Hapus semua data?', msg: 'Semua motor, riwayat sewa, rekening & pengaturan akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.', ok: 'Hapus semua', type: 'danger', ic: 'trash' })) {
      Store.reset(); render(); toast('Semua data dihapus', 'warn');
    }
  },
  'export': () => {
    download(`backup-motorent-${toDateInput(new Date())}.json`, JSON.stringify(Store.data, null, 2), 'application/json');
    toast('Backup diunduh');
  },
  'export-csv': () => {
    const range = histRange();
    const rows = Store.data.rentals.filter(r => inRange(r, range)).sort((a, b) => new Date(a.start) - new Date(b.start));
    const head = ['Invoice', 'Motor', 'Plat', 'Penyewa', 'No HP', 'NIK', 'Jaminan', 'Alamat', 'Mulai', 'Kembali', 'Dikembalikan', 'Durasi (hari)', 'Harga', 'Denda', 'Total', 'Metode', 'Pembayaran', 'Status'];
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = rows.map(r => [r.invoice, mName(r), mPlate(r), r.customer.name, r.customer.phone, r.customer.nik, r.customer.guarantee, r.customer.address, fmtDT(r.start), fmtDT(r.end), r.returnedAt ? fmtDT(r.returnedAt) : '', rentDays(r.start, r.end), r.price, r.lateFee || 0, rTotal(r), PAY[r.paymentMethod].label, r.paymentStatus === 'paid' ? 'Lunas' : 'Belum', RSTATE[rentalState(r)].label].map(q).join(';'));
    download(`riwayat-sewa-${toDateInput(new Date())}.csv`, '\ufeff' + [head.map(q).join(';'), ...lines].join('\n'), 'text/csv');
    toast(`${rows.length} baris diekspor`);
  },
  'import': () => $('#importFile').click(),
  'qris-upload': () => $('#qrisFile').click(),
  'qris-remove': () => { Store.data.settings.qrisImage = ''; Store.save(); render(); toast('Gambar QRIS dihapus', 'warn'); },
  'del-bank': d => { Store.data.settings.banks = Store.data.settings.banks.filter(b => b.id !== d.id); Store.save(); render(); toast('Rekening dihapus', 'warn'); },
};
function fallbackCopy(text, cb) {
  const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
  try { document.execCommand('copy'); cb(); } catch (e) { toast('Gagal menyalin', 'error'); }
  t.remove();
}
function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  if (el.tagName === 'BUTTON' || (el.tagName === 'A' && el.getAttribute('href') === '#')) e.preventDefault();
  fn(el.dataset, el);
});
document.addEventListener('input', e => {
  const key = e.target.dataset && e.target.dataset.bind;
  if (!key || e.target.tagName === 'SELECT' || e.target.type === 'date') return;
  App.state[key] = e.target.value;
  render(e.target.id);
});
document.addEventListener('change', e => {
  const key = e.target.dataset && e.target.dataset.bind;
  if (!key || !(e.target.tagName === 'SELECT' || e.target.type === 'date')) return;
  App.state[key] = e.target.value;
  render();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && modalStack.length) closeModal(); });

$('#importFile').addEventListener('change', e => {
  const file = e.target.files[0]; if (!file) return;
  const rd = new FileReader();
  rd.onload = async () => {
    try {
      const d = JSON.parse(rd.result);
      if (!Array.isArray(d.motors) || !Array.isArray(d.rentals)) throw new Error('format');
      if (!(await confirmDialog({ title: 'Pulihkan data?', msg: `Ditemukan ${d.motors.length} motor & ${d.rentals.length} data sewa. Data saat ini akan diganti.`, ok: 'Pulihkan', type: 'primary', ic: 'upload' }))) return;
      localStorage.setItem(DB_KEY, JSON.stringify(d)); Store.load(); render(); toast('Data berhasil dipulihkan');
    } catch (err) { toast('File backup tidak valid', 'error'); }
  };
  rd.readAsText(file); e.target.value = '';
});
$('#qrisFile').addEventListener('change', e => {
  const file = e.target.files[0]; if (!file) return;
  const img = new Image();
  img.onload = () => {
    const max = 700, sc = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = img.width * sc; c.height = img.height * sc;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
    Store.data.settings.qrisImage = c.toDataURL('image/jpeg', 0.88);
    Store.save(); render(); toast('Gambar QRIS tersimpan');
    URL.revokeObjectURL(img.src);
  };
  img.onerror = () => toast('Gambar tidak dapat dibaca', 'error');
  img.src = URL.createObjectURL(file);
  e.target.value = '';
});

/* ---------- Init ---------- */
function tickClock() {
  const d = new Date();
  $('#clock').textContent = `${DAYS[d.getDay()]}, ${fmtDate(d)} · ${fmtTime(d)}`;
}
(function init() {
  $$('[data-icon]').forEach(el => (el.outerHTML = icon(el.dataset.icon)));
  Store.load();
  window.addEventListener('hashchange', navigate);
  navigate();
  tickClock();
  setInterval(tickClock, 15000);
  // refresh countdowns every minute (skip while typing or modal open)
  setInterval(() => {
    const a = document.activeElement;
    if (!modalStack.length && !(a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName))) render();
  }, 60000);
})();
