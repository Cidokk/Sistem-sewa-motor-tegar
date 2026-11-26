/* =========================================================
   Store: data persistence (localStorage) + demo seed
   ========================================================= */
const DB_KEY = 'motorent_owner_db_v1';

const THEMES = {
  charcoal: ['#111827', '#374151'],
  graphite: ['#27272a', '#52525b'],
  slate: ['#334155', '#64748b'],
  ash: ['#4b5563', '#9ca3af'],
  smoke: ['#52525b', '#a1a1aa'],
  stone: ['#44403c', '#78716c'],
  steel: ['#1e293b', '#475569'],
  silver: ['#6b7280', '#d1d5db'],
};
const themeGrad = t => { const [a, b] = THEMES[t] || THEMES.charcoal; return `linear-gradient(135deg, ${a}, ${b})`; };

function defaultData() {
  return {
    version: 1,
    motors: [],
    rentals: [],
    settings: { businessName: 'MotoRent', ownerName: 'Owner', banks: [], qrisImage: '', qrisMerchant: '', seq: 0 },
  };
}

const Store = {
  data: null,
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(DB_KEY)); } catch (e) { d = null; }
    const def = defaultData();
    this.data = Object.assign(def, d || {});
    this.data.settings = Object.assign(defaultData().settings, (d && d.settings) || {});
    this.data.motors = this.data.motors || [];
    this.data.rentals = this.data.rentals || [];
  },
  save() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(this.data)); }
    catch (e) { toast('Penyimpanan browser penuh. Coba hapus/kecilkan gambar QRIS atau ekspor data.', 'error'); }
  },
  motor(id) { return this.data.motors.find(m => m.id === id); },
  rental(id) { return this.data.rentals.find(r => r.id === id); },
  nextInvoice(date) {
    const d = new Date(date);
    this.data.settings.seq = (this.data.settings.seq || 0) + 1;
    return `INV-${String(d.getFullYear()).slice(2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${String(this.data.settings.seq).padStart(4, '0')}`;
  },
  reset() { this.data = defaultData(); this.save(); },
};

/* ---------- Demo data generator ---------- */
function seedDemo() {
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const names = ['Budi Santoso', 'Siti Rahmawati', 'Andi Pratama', 'Dewi Lestari', 'Rizky Maulana', 'Putri Ayu', 'Agus Setiawan', 'Rina Kartika', 'Fajar Nugroho',
    'Intan Permata', 'Dimas Saputra', 'Nadia Safitri', 'Yoga Prasetyo', 'Melati Sari', 'Hendra Wijaya', 'Laras Ningtyas', 'Bayu Aditya', 'Citra Anggraini',
    'Eko Purnomo', 'Fitri Handayani', 'Gilang Ramadhan', 'Hana Pertiwi', 'Irfan Hakim', 'Joko Susilo', 'Kevin Hartono', 'Lia Amalia', 'Michael Tan', 'Sarah Wijaya'];
  const cities = ['Jl. Malioboro No. 12, Yogyakarta', 'Jl. Kaliurang Km 5, Sleman', 'Jl. Parangtritis No. 88, Bantul', 'Jl. Magelang Km 7, Sleman', 'Jl. Solo No. 45, Depok', 'Jakarta Selatan', 'Bandung, Jawa Barat', 'Surabaya, Jawa Timur', 'Semarang, Jawa Tengah'];
  const customer = () => ({ name: pick(names), phone: '08' + R(11, 99) + R(10000000, 99999999), nik: '34' + String(R(1e7, 99999999)) + String(R(100000, 999999)), guarantee: pick(['KTP', 'KTP', 'SIM', 'KK', 'Kartu Mahasiswa']), address: pick(cities) });
  const methodPick = () => { const x = Math.random(); return x < 0.4 ? 'cash' : x < 0.75 ? 'transfer' : 'qris'; };
  const plate = () => `AB ${R(1000, 9999)} ${pick(['XA', 'YB', 'KC', 'RT', 'UJ', 'DM', 'PL', 'GH', 'NS', 'EZ'])}`;

  const list = [
    { name: 'Honda Vario 125', brand: 'Honda', type: 'Matic', year: 2023, color: 'Merah Doff', pricePerDay: 85000, theme: 'charcoal', pop: 0.62 },
    { name: 'Honda Beat Street', brand: 'Honda', type: 'Matic', year: 2022, color: 'Hitam', pricePerDay: 70000, theme: 'graphite', pop: 0.72 },
    { name: 'Honda Scoopy', brand: 'Honda', type: 'Matic', year: 2023, color: 'Krem', pricePerDay: 80000, theme: 'stone', pop: 0.55 },
    { name: 'Honda PCX 160', brand: 'Honda', type: 'Matic', year: 2024, color: 'Putih Mutiara', pricePerDay: 150000, theme: 'slate', pop: 0.42 },
    { name: 'Yamaha NMAX Turbo', brand: 'Yamaha', type: 'Matic', year: 2024, color: 'Abu-abu', pricePerDay: 160000, theme: 'steel', pop: 0.5 },
    { name: 'Yamaha Aerox 155', brand: 'Yamaha', type: 'Matic', year: 2023, color: 'Biru', pricePerDay: 120000, theme: 'ash', pop: 0.36 },
    { name: 'Yamaha Fazzio', brand: 'Yamaha', type: 'Matic', year: 2023, color: 'Hijau Mint', pricePerDay: 90000, theme: 'smoke', pop: 0.46 },
    { name: 'Honda Beat CBS', brand: 'Honda', type: 'Matic', year: 2021, color: 'Putih', pricePerDay: 65000, theme: 'silver', pop: 0.5 },
  ];
  const now = new Date();
  const today0 = startOfDay(now);
  const histEnd = addDays(today0, -1);
  const motors = list.map(m => ({ id: uid(), name: m.name, brand: m.brand, type: m.type, year: m.year, color: m.color, plate: plate(), pricePerDay: m.pricePerDay, theme: m.theme, maintenance: false, notes: '', createdAt: addDays(today0, -100).toISOString(), _pop: m.pop }));
  const rentals = [];
  const mk = (m, s, e, extra = {}) => {
    const days = rentDays(s, e);
    let price = days * m.pricePerDay;
    if (Math.random() < 0.15) price = Math.round((price * 0.9) / 1000) * 1000;
    const method = extra.paymentMethod || methodPick();
    return Object.assign({
      id: uid(), invoice: '', motorId: m.id, motorSnap: { name: m.name, plate: m.plate }, customer: customer(),
      start: new Date(s).toISOString(), end: new Date(e).toISOString(), price, lateFee: 0,
      paymentMethod: method, bankId: '', paymentStatus: 'paid', paidAt: new Date(s).toISOString(),
      status: 'returned', returnedAt: new Date(+new Date(e) - R(0, 90) * 6e4).toISOString(),
      notes: '', createdAt: new Date(s).toISOString(), extensions: [],
    }, extra);
  };

  motors.forEach(m => {
    let d = addDays(today0, -92);
    while (d < histEnd) {
      if (Math.random() < m._pop) {
        const days = pick([1, 1, 1, 2, 2, 2, 3, 3, 4, 7]);
        const s = new Date(d); s.setHours(R(7, 15), pick([0, 15, 30, 45]), 0, 0);
        const e = addDays(s, days);
        if (e >= histEnd) break;
        rentals.push(mk(m, s, e));
        d = addDays(startOfDay(e), 1 + R(0, 2));
      } else d = addDays(d, 1);
    }
  });

  const banks = [
    { id: uid(), bank: 'BCA', number: '8720 1234 56', holder: 'MotoRent Jogja' },
    { id: uid(), bank: 'Mandiri', number: '1370 0123 4567 8', holder: 'MotoRent Jogja' },
    { id: uid(), bank: 'BRI', number: '0123 0100 4567 509', holder: 'MotoRent Jogja' },
  ];

  // Current situation (all payment methods start pending until owner confirms)
  const ago = h => addHours(now, -h);
  const safeStart = d => (d < histEnd ? addHours(histEnd, 2) : d);
  rentals.push(mk(motors[0], ago(3), addHours(now, 21), { status: 'active', returnedAt: null, paymentMethod: 'transfer', bankId: banks[0].id, paymentStatus: 'pending', paidAt: null }));
  rentals.push(mk(motors[1], safeStart(ago(26)), addHours(now, 5), { status: 'active', returnedAt: null, paymentMethod: 'cash', paymentStatus: 'paid' }));
  rentals.push(mk(motors[3], ago(1), addDays(now, 2), { status: 'active', returnedAt: null, paymentMethod: 'cash', paymentStatus: 'pending', paidAt: null }));
  rentals.push(mk(motors[4], safeStart(ago(30)), ago(2), { status: 'active', returnedAt: null, paymentMethod: 'qris', paymentStatus: 'pending', paidAt: null }));
  const tm = addDays(today0, 1); tm.setHours(9, 0, 0, 0);
  rentals.push(mk(motors[2], tm, addDays(tm, 2), { status: 'active', returnedAt: null, paymentMethod: 'transfer', bankId: banks[1].id, paymentStatus: 'pending', paidAt: null, createdAt: ago(5).toISOString() }));

  // One historical cash still awaiting confirmation
  const lastOf6 = rentals.filter(r => r.motorId === motors[6].id && r.status === 'returned').pop();
  if (lastOf6) Object.assign(lastOf6, { paymentMethod: 'cash', paymentStatus: 'pending', paidAt: null });
  motors[7].maintenance = true;
  motors[7].notes = 'Servis rutin & ganti oli';

  rentals.sort((a, b) => new Date(a.start) - new Date(b.start));
  const data = defaultData();
  data.settings = { businessName: 'MotoRent Jogja', ownerName: 'Pak Hendra', banks, qrisImage: '', qrisMerchant: 'MOTORENT JOGJA', seq: 0 };
  Store.data = data;
  rentals.forEach(r => { r.invoice = Store.nextInvoice(r.start); });
  motors.forEach(m => delete m._pop);
  data.motors = motors;
  data.rentals = rentals;
  Store.save();
}
