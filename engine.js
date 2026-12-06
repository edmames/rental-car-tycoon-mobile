'use strict';

// The simulation has no DOM, clock, storage or renderer dependency.
(function expose(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RodaEngine = api;
})(globalThis, function engineFactory() {
  const VERSION = 6;
  const DAY_SECONDS = 180;
  const MAX_CARS = 8;
  const RESERVE = 100000;
  const BANK = Object.freeze({ emergencyAmount: 250000, debtCap: 1500000, repaymentDivisor: 10, transferSteps: Object.freeze([50000, 100000, 250000]) });
  const emptyFinanceDay = () => ({ bonus: 0, loans: 0, saved: 0, withdrawn: 0, repayments: 0, sale: 0 });
  const newFinance = (partialDay = false) => ({ savings: 0, day: emptyFinanceDay(), partialDay });
  const MODELS = {
    Brio: { type: 'city', seats: 5, bags: 1, comfort: 1, price: 680000, rate: 180000 },
    Calya: { type: 'city', seats: 7, bags: 1, comfort: 1, price: 790000, rate: 195000 },
    Sigra: { type: 'city', seats: 7, bags: 1, comfort: 1, price: 760000, rate: 190000 },
    Avanza: { type: 'mpv', seats: 7, bags: 3, comfort: 2, price: 1100000, rate: 275000 },
    Innova: { type: 'mpv', seats: 7, bags: 4, comfort: 3, price: 1550000, rate: 340000 },
    Fortuner: { type: 'suv', seats: 7, bags: 3, comfort: 3, price: 2150000, rate: 420000 },
    Pajero: { type: 'suv', seats: 7, bags: 3, comfort: 3, price: 2200000, rate: 430000 },
    BMW: { type: 'suv', seats: 5, bags: 2, comfort: 4, price: 2600000, rate: 520000 }
  };
  const NEEDS = {
    mudik: { label: '7 kursi + bagasi', icon: 'luggage', seats: 7, bags: 2, comfort: 1, clean: 65, fuel: 40, condition: 60, hours: 6 },
    school: { label: 'Antar sekolah', icon: 'school', seats: 4, bags: 0, comfort: 1, clean: 65, fuel: 35, condition: 60, hours: 4 },
    business: { label: 'Rapat tepat waktu', icon: 'clock', seats: 3, bags: 1, comfort: 2, clean: 80, fuel: 50, condition: 75, hours: 4 },
    tourist: { label: 'Wisata 8 jam', icon: 'camera', seats: 4, bags: 1, comfort: 1, clean: 70, fuel: 65, condition: 70, hours: 8 },
    wedding: { label: 'Mobil bersih', icon: 'sparkle', seats: 4, bags: 1, comfort: 2, clean: 95, fuel: 50, condition: 85, hours: 6 },
    vip: { label: 'VIP prioritas', icon: 'star', seats: 4, bags: 2, comfort: 3, clean: 90, fuel: 65, condition: 90, hours: 4 },
    scammer: { label: 'Cek dokumen', icon: 'document', seats: 4, bags: 1, comfort: 1, clean: 65, fuel: 35, condition: 55, hours: 4 }
  };
  const CARE = {
    wash: { label: 'Cuci', working: 'Mencuci', icon: 'wash', stat: 'clean', cost: 25000, duration: 5 },
    fuel: { label: 'Isi BBM', working: 'Isi BBM', icon: 'fuel', stat: 'fuel', cost: 55000, duration: 4 },
    service: { label: 'Servis', working: 'Servis', icon: 'tool', stat: 'condition', cost: 95000, duration: 7 }
  };
  const ZONES = {
    wash: { label: 'Area cuci', cost: 0, trips: 0 },
    fuel: { label: 'Pom mini', cost: 0, trips: 0 },
    service: { label: 'Bengkel', cost: 180000, trips: 0 },
    expansion: { label: 'Lot +3 mobil', cost: 650000, trips: 3 },
    premium: { label: 'Armada premium', cost: 450000, trips: 6 }
  };
  const TEAM = {
    cleaner: { label: 'Petugas cuci', cost: 240000, action: 'wash' },
    mechanic: { label: 'Mekanik', cost: 360000, action: 'service' },
    ads: { label: 'Iklan lokal', cost: 200000, action: null }
  };
  const NAMES = ['Nadia Prameswari', 'Bima Saputra', 'Rani Kusuma', 'Dimas Pratama', 'Putri Maharani', 'Fajar Ramadhan', 'Salma Utami', 'Bagas Wicaksono', 'Tania Larasati', 'Agung Permana', 'Alya Safitri', 'Reza Mahendra'];
  const MAX_RECOVERY_COST = 75000;
  const DESTINATIONS = ['Antar keluarga ke stasiun kota', 'Kunjungan kantor cabang', 'Antar rombongan ke gedung acara', 'Wisata kebun raya', 'Penjemputan di bandara'];
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
  const capacity = (s) => s.zones.expansion ? 8 : 5;
  const spec = (car) => MODELS[car.model];
  const salePrice = (car) => {
    const quality = .55 * car.condition + .25 * car.clean + .2 * car.fuel;
    return Math.round(MODELS[car.model].price * (.25 + .3 * quality / 100) / 5000) * 5000;
  };
  const goal = (s) => Math.min(3500000, 900000 + (s.day - 1) * 125000);
  const clock = (s) => {
    const minute = 480 + Math.floor(s.elapsed / DAY_SECONDS * 720);
    return `${String(Math.floor(minute / 60)).padStart(2, '0')}.${String(minute % 60).padStart(2, '0')}`;
  };
  function createCar(model, id) {
    return { id, model, type: MODELS[model].type, plate: `B ${1284 + id * 173} RDA`, clean: 100, fuel: 100, condition: 100, status: 'idle', needsInspection: false, timer: 0, duration: 0, rental: null, care: null, lastReport: null };
  }
  function request(id, persona, options = {}) {
    const need = NEEDS[persona];
    const r = { id, persona, name: NAMES[(id - 1) % NAMES.length], hours: need.hours, payout: Math.round((persona === 'mudik' ? 275000 : persona === 'business' || persona === 'wedding' ? 300000 : persona === 'vip' ? 460000 : 185000) * need.hours / 4), patience: 85, maxPatience: 85, verification: 'verified', documents: { identity: `RDA-${1000 + id}`, contract: `RDA-${1000 + id}` }, orderType: 'standard', ...options };
    // Deliberately non-dialable. These are game documents, not real identity/contact data.
    r.contract = { phone: `08xx-0000-${String(id % 10000).padStart(4, '0')}`, destination: DESTINATIONS[(id - 1) % DESTINATIONS.length], route: 'local', schedule: 'flexible', contact: 'confirmed', downPayment: r.orderType === 'premium' ? Math.floor(r.payout * .25 / 5000) * 5000 : 0, reviewed: false, ...options.contract };
    return r;
  }
  function riskInfo(r) {
    const c = r.contract;
    const signals = [];
    if (c.route === 'out-of-town') signals.push('Rute luar kota, waktu tempuh lebih panjang');
    if (c.schedule === 'tight') signals.push('Jadwal pulang mepet, tanpa kelonggaran');
    if (c.contact === 'unconfirmed') signals.push('Kontak belum mengonfirmasi jadwal pulang');
    const level = signals.length >= 2 ? 'high' : signals.length ? 'elevated' : 'low';
    return { level, label: level === 'high' ? 'Risiko tinggi' : level === 'elevated' ? 'Risiko meningkat' : 'Risiko rendah', signals, requiresConfirmation: signals.length > 0, lateChance: level === 'high' ? .5 : level === 'elevated' ? .3 : 0, maxDelay: level === 'high' ? 12 : level === 'elevated' ? 8 : 0, maxRecoveryCost: Math.min(MAX_RECOVERY_COST, level === 'high' ? 75000 : level === 'elevated' ? 50000 : 0, Math.floor(r.payout * .2 / 5000) * 5000) };
  }
  function normalOutcome(hours) {
    return { kind: 'normal', delay: 0, recoveryCost: 0, wear: { clean: 45, fuel: hours * 4.5 + 4, condition: 15 } };
  }
  function createState() {
    const returned = createCar('Calya', 3);
    Object.assign(returned, { clean: 43, fuel: 28, condition: 78, needsInspection: true, lastReport: 'Kembali dari bandara' });
    const sigra = createCar('Sigra', 4);
    Object.assign(sigra, { clean: 88, fuel: 18, condition: 92, needsInspection: true, lastReport: 'Kembali dari antar sekolah' });
    return { version: VERSION, cash: 1250000, rating: 4.8, debt: 0, finance: newFinance(), day: 1, elapsed: 0, dayRevenue: 0, dayExpenses: 0, totalRevenue: 0, totalTrips: 0, missed: 0, nextCarId: 6, nextBookingId: 4, nextLedgerId: 2, spawnIn: 18, tutorialDone: false, zones: { wash: true, fuel: true, service: false, expansion: false, premium: false }, upgrades: { cleaner: 0, mechanic: 0, ads: 0 }, cars: [createCar('Brio', 1), createCar('Avanza', 2), returned, sigra, createCar('Innova', 5)], requests: [request(1, 'school'), request(2, 'mudik', { orderType: 'premium', payout: 660000, contract: { destination: 'Antar keluarga ke Cirebon', route: 'out-of-town', schedule: 'tight' } }), request(3, 'scammer', { verification: 'pending', documents: { identity: 'RDA-1003', contract: 'RDA-2081' } })], ledger: [{ id: 1, amount: 1250000, label: 'Modal awal', kind: 'capital', day: 1, time: '08.00' }], tripHistory: [] };
  }
  function cleared(r) { return r.verification === 'verified' && r.documents.identity === r.documents.contract; }
  function ready(car) { return car.status === 'idle' && !car.needsInspection && car.clean >= 65 && car.fuel >= 35 && car.condition >= 55; }
  function suitability(car, r, checkAvailability = true) {
    if (!car || !r) return { ok: false, reason: 'Pilihan tidak tersedia' };
    if (checkAvailability && car.status !== 'idle') return { ok: false, reason: 'Mobil masih dipakai' };
    if (checkAvailability && car.needsInspection) return { ok: false, reason: 'Periksa mobil kembali dulu' };
    const m = spec(car), n = NEEDS[r.persona];
    if (m.seats < n.seats) return { ok: false, reason: `Butuh ${n.seats} kursi` };
    if (m.bags < n.bags) return { ok: false, reason: 'Bagasi kurang lapang' };
    if (m.comfort < n.comfort) return { ok: false, reason: 'Butuh kelas lebih nyaman' };
    if (checkAvailability) {
      for (const [key, label] of [['clean', 'Kebersihan'], ['fuel', 'BBM'], ['condition', 'Kondisi']]) {
        if (car[key] < n[key]) return { ok: false, reason: `${label} min. ${n[key]}%` };
      }
    }
    return { ok: true, reason: 'Cocok' };
  }
  function findCar(s, r) { return s.cars.filter((c) => suitability(c, r).ok).sort((a, b) => spec(a).rate - spec(b).rate)[0]; }
  function validate(s) { return validateState(s, VERSION); }
  function validateState(s, version) {
    const num = (v, lo = 0, hi = 1e12) => Number.isFinite(v) && v >= lo && v <= hi;
    const int = (v, lo = 0, hi = 1e12) => Number.isInteger(v) && num(v, lo, hi);
    const text = (v, max = 140) => typeof v === 'string' && v.length > 0 && v.length <= max;
    const documents = (r) => r.documents && text(r.documents.identity, 24) && text(r.documents.contract, 24);
    const contract = (r) => ['standard', 'premium'].includes(r.orderType) && r.contract && /^08xx-0000-\d{4}$/.test(r.contract.phone) && text(r.contract.destination, 100) && ['local', 'out-of-town'].includes(r.contract.route) && ['flexible', 'tight'].includes(r.contract.schedule) && ['confirmed', 'unconfirmed'].includes(r.contract.contact) && int(r.contract.downPayment, 0, Math.floor(r.payout / 2)) && typeof r.contract.reviewed === 'boolean';
    if (!s || s.version !== version || !int(s.cash) || !num(s.rating, 1, 5) || !int(s.debt, 0, 1500000) || !int(s.day, 1, 100000) || !num(s.elapsed, 0, DAY_SECONDS - 1e-8)) return false;
    if (!['dayRevenue', 'dayExpenses', 'totalRevenue', 'totalTrips', 'missed'].every((k) => int(s[k]))) return false;
    if (version >= 6 && (!s.finance || !int(s.finance.savings) || typeof s.finance.partialDay !== 'boolean' || !s.finance.day || !Object.keys(emptyFinanceDay()).every((k) => k === 'sale' ? s.finance.day[k] === undefined || int(s.finance.day[k]) : int(s.finance.day[k])) || s.finance.day.repayments > s.dayExpenses)) return false;
    if (!['nextCarId', 'nextBookingId', 'nextLedgerId'].every((k) => int(s[k], 1, 1e9))) return false;
    if (!num(s.spawnIn, 0, 60) || typeof s.tutorialDone !== 'boolean' || !s.zones || !s.upgrades) return false;
    if (!Object.keys(ZONES).every((k) => typeof s.zones[k] === 'boolean') || !s.zones.wash || !s.zones.fuel) return false;
    if (!Object.keys(TEAM).every((k) => int(s.upgrades[k], 0, 3))) return false;
    if (!Array.isArray(s.cars) || s.cars.length < 1 || s.cars.length > capacity(s)) return false;
    const carIds = new Set(), busy = new Set(), bookingIds = new Set();
    if (version >= 5) {
      if (!Array.isArray(s.tripHistory) || s.tripHistory.length > Math.min(20, s.totalTrips)) return false;
      for (const h of s.tripHistory) {
        if (!h || !int(h.bookingId, 1) || bookingIds.has(h.bookingId) || !int(h.completedDay, 1, s.day) || !own(MODELS, h.model) || !text(h.plate, 24) || !text(h.name, 60) || !['normal', 'late'].includes(h.outcome) || !int(h.totalFare, 1, 1e8) || !int(h.downPayment, 0, Math.floor(h.totalFare / 2)) || !int(h.settlement, 0, h.totalFare) || h.downPayment + h.settlement !== h.totalFare || !int(h.recoveryCost, 0, MAX_RECOVERY_COST) || !int(h.installmentsPaid, 0, Math.floor(h.downPayment / 10) + Math.floor(h.settlement / 10)) || typeof h.installmentsKnown !== 'boolean') return false;
        if (h.outcome === 'normal' && h.recoveryCost !== 0) return false;
        bookingIds.add(h.bookingId);
      }
    }
    for (const c of s.cars) {
      if (!c || !int(c.id, 1) || carIds.has(c.id) || !own(MODELS, c.model) || c.type !== spec(c).type || !text(c.plate, 24)) return false;
      carIds.add(c.id);
      if (!['clean', 'fuel', 'condition'].every((k) => num(c[k], 0, 100)) || typeof c.needsInspection !== 'boolean') return false;
      if (!['idle', 'rented', 'care', 'inspecting'].includes(c.status) || !num(c.timer, 0, 120) || !num(c.duration, 0, 120)) return false;
      if (c.lastReport !== null && !text(c.lastReport)) return false;
      if (c.status === 'idle' && (c.timer !== 0 || c.duration !== 0 || c.rental !== null || c.care !== null)) return false;
      if (c.status === 'rented') {
        const r = c.rental;
        if (!r || c.care !== null || !text(r.name, 60) || !int(r.payout, 1, 1e8) || !own(NEEDS, r.persona) || ![4, 6, 8].includes(r.hours) || typeof r.prime !== 'boolean') return false;
        if (version >= 4) {
          if (!int(r.id, 1) || bookingIds.has(r.id) || !documents(r) || r.documents.identity !== r.documents.contract || !contract(r) || !r.contract.reviewed || !int(r.acceptedDay, 1, s.day)) return false;
          bookingIds.add(r.id);
          const risk = riskInfo(r), o = r.outcome;
          if (typeof r.riskConfirmed !== 'boolean' || risk.requiresConfirmation && !r.riskConfirmed) return false;
          if (!r.payment || r.payment.dpReceived !== r.contract.downPayment || r.payment.balanceDue !== r.payout - r.contract.downPayment) return false;
          // An active booking has only received its DP, never its future settlement.
          if (version >= 5 && (!int(r.payment.installmentsPaid, 0, Math.floor(r.payment.dpReceived / 10)) || typeof r.payment.installmentsKnown !== 'boolean')) return false;
          if (!o || !['normal', 'late'].includes(o.kind) || !o.wear || !num(o.wear.clean, 38, 52) || !num(o.wear.fuel, r.hours * 4.5, r.hours * 4.5 + 9) || !num(o.wear.condition, 10, 20)) return false;
          if (o.kind === 'normal' ? o.delay !== 0 || o.recoveryCost !== 0 : !risk.requiresConfirmation || o.delay !== risk.maxDelay || o.recoveryCost !== risk.maxRecoveryCost) return false;
          if (r.legacyDuration !== undefined && (!num(r.legacyDuration, .000001, 120) || o.kind !== 'normal' || risk.requiresConfirmation || r.contract.downPayment !== 0)) return false;
          if (c.duration !== (r.legacyDuration ?? r.hours * 4) + o.delay) return false;
        }
      } else if (c.rental !== null) return false;
      if (c.status === 'care') {
        if (!c.care || !own(CARE, c.care.action) || !s.zones[c.care.action] || typeof c.care.automatic !== 'boolean' || !['queued', 'moving', 'working', 'returning'].includes(c.care.phase) || c.needsInspection) return false;
        if (c.care.phase !== 'queued') {
          if (busy.has(c.care.action)) return false;
          busy.add(c.care.action);
        }
      } else if (c.care !== null) return false;
      if (c.status === 'care' && c.care.phase === 'queued') { if (c.timer !== 0) return false; }
      else if (c.status !== 'idle' && (c.timer <= 0 || c.duration <= 0 || c.timer > c.duration)) return false;
      if (c.status === 'inspecting' && !c.needsInspection) return false;
    }
    if (s.nextCarId <= Math.max(...carIds)) return false;
    if (!Array.isArray(s.requests) || s.requests.length > 4) return false;
    for (const r of s.requests) {
      if (!r || !int(r.id, 1) || bookingIds.has(r.id) || !own(NEEDS, r.persona) || !text(r.name, 60) || !int(r.payout, 1, 1e8) || ![4, 6, 8].includes(r.hours)) return false;
      bookingIds.add(r.id);
      if (!num(r.maxPatience, 1, 180) || !num(r.patience, .000001, r.maxPatience) || !['pending', 'verified', 'rejected'].includes(r.verification)) return false;
      if (!documents(r)) return false;
      if (r.verification === 'verified' && r.documents.identity !== r.documents.contract) return false;
      if (version >= 4 && (!contract(r) || r.contract.reviewed && !cleared(r))) return false;
    }
    if (s.nextBookingId <= Math.max(0, ...bookingIds) || !Array.isArray(s.ledger) || s.ledger.length > 40) return false;
    const entries = new Set();
    for (const l of s.ledger) {
      if (!l || !int(l.id, 1) || entries.has(l.id) || !Number.isInteger(l.amount) || !num(Math.abs(l.amount), 1) || !text(l.label) || !int(l.day, 1, s.day) || !/^\d{2}\.\d{2}$/.test(l.time) || !['capital', 'rental', 'down-payment', 'recovery', 'care', 'upgrade', 'bonus', 'loan', 'repayment', ...(version >= 6 ? ['savings-deposit', 'savings-withdrawal', 'sale'] : [])].includes(l.kind)) return false;
      if (version >= 6 && (['savings-deposit', 'repayment'].includes(l.kind) && l.amount > 0 || ['savings-withdrawal', 'loan', 'sale'].includes(l.kind) && l.amount < 0)) return false;
      if (version >= 4 && l.bookingId !== undefined && !int(l.bookingId, 1, s.nextBookingId - 1)) return false;
      entries.add(l.id);
    }
    return s.nextLedgerId > Math.max(0, ...entries);
  }
  function migrate(old) {
    if (old?.version === 5) {
      if (!validateState(old, 5)) return null;
      const s = JSON.parse(JSON.stringify(old));
      s.version = VERSION; s.finance = newFinance(true);
      // Bounded historical logs cannot prove all prior loans, transfers or bonuses.
      // Preserve every legacy balance and report the first finance day as partial.
      return validate(s) ? s : null;
    }
    if (old?.version === 4) {
      if (!validateState(old, 4)) return null;
      const s = JSON.parse(JSON.stringify(old));
      s.version = 5;
      s.tripHistory = [];
      for (const c of s.cars) if (c.status === 'rented') {
        const p = c.rental.payment;
        const dpRows = s.ledger.filter((l) => l.kind === 'down-payment' && l.bookingId === c.rental.id);
        const repaymentRows = s.ledger.filter((l) => l.kind === 'repayment' && l.bookingId === c.rental.id);
        const recorded = repaymentRows.reduce((sum, l) => sum - l.amount, 0);
        const plausible = repaymentRows.length <= 1 && repaymentRows.every((l) => l.amount < 0) && recorded <= Math.floor(p.dpReceived / 10);
        // The cash log is bounded. A retained DP proves its newer repayment is retained
        // too; otherwise keep only provable amounts and explicitly mark them partial.
        const known = p.dpReceived === 0 || plausible && dpRows.length === 1 && dpRows[0].amount === p.dpReceived && repaymentRows.every((l) => l.id > dpRows[0].id);
        const installmentsPaid = plausible ? recorded : 0;
        c.rental.payment = { ...p, installmentsPaid, installmentsKnown: known };
      }
      return migrate(s);
    }
    if (old?.version === 3) {
      if (!validateState(old, 3)) return null;
      const s = JSON.parse(JSON.stringify(old));
      s.version = 5;
      s.tripHistory = [];
      s.requests = s.requests.map((r) => request(r.id, r.persona, r));
      for (const c of s.cars) if (c.status === 'rented') {
        const r = c.rental, id = s.nextBookingId++;
        const defaults = request(id, r.persona, { payout: r.payout, hours: r.hours, contract: { reviewed: true } });
        c.rental = { ...defaults, ...r, id, acceptedDay: s.day, riskConfirmed: false, payment: { dpReceived: 0, balanceDue: r.payout, installmentsPaid: 0, installmentsKnown: true }, outcome: normalOutcome(r.hours) };
        // Preserve even V3 imports with nonstandard, previously valid rental timers.
        if (c.duration !== r.hours * 4) c.rental.legacyDuration = c.duration;
      }
      return migrate(s);
    }
    if (!old || old.version !== 1 || !Number.isInteger(old.cash) || old.cash < 0 || !Array.isArray(old.cars) || !old.cars.length || old.cars.length > 8) return null;
    const s = createState();
    s.cash = old.cash; s.rating = clamp(Number(old.rating) || 4.8, 1, 5);
    s.day = Number.isInteger(old.day) && old.day > 0 ? old.day : 1;
    s.totalTrips = Number.isInteger(old.totalTrips) && old.totalTrips >= 0 ? old.totalTrips : 0;
    s.totalRevenue = Number.isInteger(old.totalRevenue) && old.totalRevenue >= 0 ? old.totalRevenue : 0;
    s.cars = old.cars.map((c, i) => {
      const model = own(MODELS, c.model) ? c.model : { city: 'Brio', mpv: 'Avanza', suv: 'Fortuner' }[c.type] || 'Brio';
      const car = createCar(model, i + 1);
      for (const key of ['clean', 'fuel', 'condition']) car[key] = clamp(Number(c[key]) || 0, 0, 100);
      car.needsInspection = c.status !== 'idle';
      // Preserve paid outstanding fares; old care is already paid, so restore its stat.
      if (c.status === 'rented' && c.rental && Number.isInteger(c.rental.payout) && c.rental.payout > 0) {
        const id = s.nextBookingId++;
        Object.assign(car, { status: 'rented', needsInspection: false, duration: 32, timer: clamp(Number(c.timer) || 1, .1, 32), rental: { ...request(id, 'school', { payout: c.rental.payout, hours: 8, contract: { reviewed: true } }), name: String(c.rental.name || 'Pelanggan').slice(0, 60), prime: Boolean(c.rental.prime), acceptedDay: s.day, riskConfirmed: false, payment: { dpReceived: 0, balanceDue: c.rental.payout, installmentsPaid: 0, installmentsKnown: true }, outcome: normalOutcome(8) } });
      } else if (c.status === 'care' && own(CARE, c.care?.action)) car[CARE[c.care.action].stat] = 100;
      return car;
    });
    s.nextCarId = s.cars.length + 1;
    s.zones.expansion = s.cars.length > 5;
    s.zones.service = Boolean(old.upgrades?.mechanic);
    s.zones.premium = s.cars.some((c) => spec(c).comfort >= 3);
    for (const k of Object.keys(TEAM)) s.upgrades[k] = clamp(Math.floor(Number(old.upgrades?.[k]) || 0), 0, 3);
    s.tutorialDone = Boolean(old.tutorialDone);
    s.finance.partialDay = true;
    return validate(s) ? s : null;
  }

  function bankQuote(s, action, amount) {
    const result = (ok, message) => ({ ok, message, action, amount });
    if (action === 'emergency') {
      if (s.cash + s.finance.savings >= RESERVE) return result(false, 'Kas + simpanan harus di bawah Rp100 rb. Tarik simpanan yang ada dulu.');
      if (s.debt + BANK.emergencyAmount > BANK.debtCap) return result(false, 'Batas utang Rp1,5 jt. Cicil utang sebelum meminjam lagi.');
      return { ...result(true, 'Pinjaman darurat tanpa bunga'), amount: BANK.emergencyAmount };
    }
    if (!['deposit', 'withdraw', 'repay'].includes(action) || !Number.isSafeInteger(amount) || amount <= 0 || amount > 1e12) return result(false, 'Nominal transaksi tidak valid');
    if (action === 'deposit' && (s.cash < amount + RESERVE || s.finance.savings + amount > 1e12)) return result(false, 'Sisakan kas operasional Rp100 rb setelah menyimpan.');
    if (action === 'withdraw' && (s.finance.savings < amount || s.cash + amount > 1e12)) return result(false, 'Saldo simpanan tidak cukup atau kas mencapai batas.');
    if (action === 'repay' && (s.debt < amount || s.cash < amount + RESERVE)) return result(false, 'Cicilan tidak boleh melebihi utang. Sisakan kas Rp100 rb.');
    return result(true, action === 'deposit' ? 'Pindahkan kas ke simpanan' : action === 'withdraw' ? 'Tarik simpanan ke kas' : 'Cicil pokok utang');
  }
  function financeSummary(s) {
    const d = s.finance.day;
    const incoming = s.dayRevenue + d.bonus + d.loans + d.withdrawn + (d.sale || 0), outgoing = s.dayExpenses + d.saved;
    return { incoming, outgoing, cashChange: incoming - outgoing, liquid: s.cash + s.finance.savings, receivable: s.cars.reduce((sum, c) => sum + (c.rental?.payment.balanceDue || 0), 0), repayments: d.repayments, sale: d.sale || 0, partialDay: s.finance.partialDay };
  }

  function create(initial = createState(), random = Math.random) {
    if (!validate(initial)) throw new Error('Simpanan rental tidak valid');
    let s = initial;
    const events = [];
    const emit = (kind, data = {}) => events.push({ kind, ...data });
    const result = (ok, message) => ({ ok, message });
    const rng = () => clamp(random(), 0, .999999);
    const pick = (a) => a[Math.floor(rng() * a.length)];
    function log(amount, label, kind, bookingId) {
      if (!amount) return;
      s.ledger.unshift({ id: s.nextLedgerId++, amount, label, kind, day: s.day, time: clock(s), ...(bookingId === undefined ? {} : { bookingId }) });
      s.ledger.length = Math.min(40, s.ledger.length);
    }
    function receive(amount, label, kind, bookingId) {
      s.cash += amount; s.dayRevenue += amount; s.totalRevenue += amount;
      log(amount, label, kind, bookingId);
      const repayment = Math.min(s.debt, Math.floor(amount / BANK.repaymentDivisor));
      if (repayment) { s.debt -= repayment; s.cash -= repayment; s.dayExpenses += repayment; s.finance.day.repayments += repayment; log(-repayment, 'Cicilan dana darurat', 'repayment', bookingId); }
      return { net: amount - repayment, repayment };
    }
    function spend(cost, label, kind = 'upgrade', reserve = 0, bookingId) {
      if (s.cash < cost + reserve) return false;
      s.cash -= cost; s.dayExpenses += cost; log(-cost, label, kind, bookingId); return true;
    }
    const careCost = (action) => action === 'wash' && s.upgrades.cleaner ? 18000 : action === 'service' && s.upgrades.mechanic ? 85000 : CARE[action].cost;
    function dispatch(id, carId, options = {}) {
      const r = s.requests.find((r) => r.id === id), c = s.cars.find((c) => c.id === carId);
      if (!r || !c) return result(false, 'Pelanggan atau mobil sudah tidak tersedia');
      if (!cleared(r)) return result(false, 'Cek KTP dan kontrak dulu');
      if (!r.contract.reviewed) return result(false, 'Tinjau tarif, DP, dan risiko kontrak dulu');
      const fit = suitability(c, r);
      if (!fit.ok) return result(false, fit.reason);
      const risk = riskInfo(r);
      if (risk.requiresConfirmation && options.confirmRisk !== true) return { ...result(false, 'Konfirmasi risiko sebelum mobil berangkat'), confirmationRequired: true };
      const late = rng() < risk.lateChance;
      const outcome = { kind: late ? 'late' : 'normal', delay: late ? risk.maxDelay : 0, recoveryCost: late ? risk.maxRecoveryCost : 0, wear: { clean: 38 + rng() * 14, fuel: r.hours * 4.5 + rng() * 9, condition: 10 + rng() * 10 } };
      c.status = 'rented'; c.duration = r.hours * 4 + outcome.delay; c.timer = c.duration;
      c.rental = { id: r.id, name: r.name, payout: r.payout, hours: r.hours, persona: r.persona, orderType: r.orderType, documents: { ...r.documents }, contract: { ...r.contract }, prime: c.clean >= 85 && c.fuel >= 65 && c.condition >= 80, acceptedDay: s.day, riskConfirmed: risk.requiresConfirmation, payment: { dpReceived: r.contract.downPayment, balanceDue: r.payout - r.contract.downPayment, installmentsPaid: 0, installmentsKnown: true }, outcome };
      s.requests = s.requests.filter((q) => q.id !== id); s.tutorialDone = true;
      const dpReceipt = receive(r.contract.downPayment, `DP ${c.model} · BK-${r.id}`, 'down-payment', r.id);
      c.rental.payment.installmentsPaid += dpReceipt.repayment;
      emit('departed', { carId: c.id, requestId: r.id, name: r.name });
      return result(true, `${c.model} berangkat · ${r.hours} jam sewa${r.contract.downPayment ? ' · DP diterima' : ''}`);
    }
    function verify(id) {
      const r = s.requests.find((r) => r.id === id);
      if (!r || r.verification !== 'pending') return result(false, 'Dokumen sudah diperiksa');
      r.verification = r.documents.identity === r.documents.contract ? 'verified' : 'rejected';
      return result(true, r.verification === 'verified' ? 'KTP dan kontrak cocok. Pilih mobil.' : 'Nomor tidak cocok. Tolak tanpa penalti.');
    }
    function review(id) {
      const r = s.requests.find((r) => r.id === id);
      if (!r) return result(false, 'Booking sudah tidak ada');
      if (r.verification === 'pending') verify(id);
      if (!cleared(r)) return result(false, 'Nomor KTP dan kontrak berbeda. Tolak tanpa penalti.');
      r.contract.reviewed = true;
      return result(true, 'Kontrak ditinjau. Tap mobil yang cocok di lot.');
    }
    function decline(id) {
      if (!s.requests.some((r) => r.id === id)) return result(false, 'Booking sudah tidak ada');
      s.requests = s.requests.filter((r) => r.id !== id);
      return result(true, 'Booking dilewati tanpa penalti');
    }
    function inspect(id) {
      const c = s.cars.find((c) => c.id === id);
      if (!c || c.status !== 'idle' || !c.needsInspection) return result(false, 'Mobil belum perlu diperiksa');
      c.status = 'inspecting'; c.duration = 1.5; c.timer = 1.5;
      emit('inspection', { carId: id });
      return result(true, 'Cek bodi, BBM, dan kabin…');
    }
    function promoteCare() {
      for (const action of Object.keys(CARE)) {
        if (s.cars.some((c) => c.status === 'care' && c.care.action === action && c.care.phase !== 'queued')) continue;
        const c = s.cars.find((c) => c.status === 'care' && c.care.action === action);
        if (c) { c.care.phase = 'moving'; c.timer = 2.4; c.duration = 2.4; emit('care-started', { carId: c.id, action }); }
      }
    }
    function maintain(id, action, automatic = false) {
      const c = s.cars.find((c) => c.id === id);
      if (!c || !own(CARE, action)) return result(false, 'Perawatan tidak tersedia');
      if (!s.zones[action]) return result(false, 'Buka bengkel dulu');
      if (c.status !== 'idle') return result(false, 'Mobil masih dipakai');
      if (c.needsInspection) return result(false, 'Periksa kondisi mobil dulu');
      if (c[CARE[action].stat] >= 100) return result(false, 'Sudah prima');
      if (!spend(careCost(action), `${CARE[action].label} · ${c.plate}`, 'care')) return result(false, 'Kas perawatan belum cukup');
      c.status = 'care'; c.care = { action, phase: 'queued', automatic }; c.timer = 0; c.duration = CARE[action].duration;
      promoteCare();
      return result(true, c.care.phase === 'queued' ? `${c.model} antre ${CARE[action].label.toLowerCase()}` : `${c.model} menuju ${CARE[action].label.toLowerCase()}`);
    }
    function workers() {
      for (const [role, action, threshold] of [['cleaner', 'wash', 85], ['mechanic', 'service', 85]]) {
        if (!s.upgrades[role] || !s.zones[action] || s.cars.some((c) => c.care?.action === action)) continue;
        const c = s.cars.find((c) => c.status === 'idle' && !c.needsInspection && c[CARE[action].stat] < threshold);
        if (c && s.cash >= careCost(action) + RESERVE) maintain(c.id, action, true);
      }
    }
    function unlock(zone) {
      if (!own(ZONES, zone) || s.zones[zone]) return result(false, 'Zona sudah terbuka');
      const z = ZONES[zone];
      if (s.totalTrips < z.trips) return result(false, `Selesaikan ${z.trips} perjalanan dulu`);
      if (!spend(z.cost, `Buka ${z.label}`, 'upgrade', RESERVE)) return result(false, 'Kas belum cukup, jaga cadangan Rp100 rb');
      s.zones[zone] = true; emit('unlocked', { zone });
      return result(true, `${z.label} dibuka`);
    }
    function modelUnlocked(model) {
      return own(MODELS, model) && (model === 'Innova' ? s.zones.service : spec({ model }).comfort >= 3 ? s.zones.premium : true);
    }
    function buy(model) {
      if (!modelUnlocked(model)) return result(false, model === 'Innova' ? 'Buka bengkel untuk Innova' : 'Buka armada premium di kantor');
      if (s.cars.length >= capacity(s)) return result(false, s.zones.expansion ? 'Lot penuh, maksimal 8 mobil' : 'Perluas lot untuk 3 slot lagi');
      if (!spend(MODELS[model].price, `Beli ${model}`, 'upgrade', RESERVE)) return result(false, 'Kas belum cukup, jaga cadangan Rp100 rb');
      const c = createCar(model, s.nextCarId++); s.cars.push(c); emit('purchased', { carId: c.id });
      s.spawnIn = Math.min(s.spawnIn, 4);
      return result(true, `${model} baru menuju lot`);
    }
    function sell(id) {
      const c = s.cars.find((car) => car.id === id);
      if (!c) return result(false, 'Mobil sudah tidak ada');
      if (s.cars.length <= 1) return result(false, 'Mobil terakhir jangan dijual');
      if (c.status !== 'idle') return result(false, 'Mobil masih dipakai');
      if (c.needsInspection) return result(false, 'Periksa mobil dulu sebelum dijual');
      const price = salePrice(c);
      s.cars = s.cars.filter((car) => car.id !== id);
      s.cash += price; s.finance.day.sale = (s.finance.day.sale || 0) + price;
      log(price, `Jual ${c.model} · ${c.plate}`, 'sale');
      emit('sold', { carId: c.id, amount: price });
      return result(true, `${c.model} terjual, kas bertambah`);
    }
    function hire(role) {
      if (!own(TEAM, role)) return result(false, 'Tim tidak tersedia');
      if (s.upgrades[role] >= 3) return result(false, 'Sudah level 3');
      if (role === 'mechanic' && !s.zones.service) return result(false, 'Buka bengkel dulu');
      const cost = TEAM[role].cost * (s.upgrades[role] + 1);
      if (!spend(cost, `${TEAM[role].label} level ${s.upgrades[role] + 1}`, 'upgrade', RESERVE)) return result(false, 'Kas belum cukup');
      s.upgrades[role]++; workers();
      return result(true, `${TEAM[role].label} level ${s.upgrades[role]} aktif`);
    }
    function emergency() {
      const quote = bankQuote(s, 'emergency'); if (!quote.ok) return quote;
      s.cash += BANK.emergencyAmount; s.debt += BANK.emergencyAmount; s.finance.day.loans += BANK.emergencyAmount; log(BANK.emergencyAmount, 'Dana darurat bank', 'loan');
      return result(true, 'Rp250 rb masuk. 10% pendapatan sewa untuk cicilan.');
    }
    function bank(action, amount) {
      if (action === 'emergency') return emergency();
      const quote = bankQuote(s, action, amount); if (!quote.ok) return quote;
      if (action === 'deposit') {
        s.cash -= amount; s.finance.savings += amount; s.finance.day.saved += amount;
        log(-amount, 'Transfer kas ke simpanan', 'savings-deposit');
      } else if (action === 'withdraw') {
        s.cash += amount; s.finance.savings -= amount; s.finance.day.withdrawn += amount;
        log(amount, 'Transfer simpanan ke kas', 'savings-withdrawal');
      } else {
        s.debt -= amount; s.finance.day.repayments += amount; spend(amount, 'Cicilan manual dana darurat', 'repayment', RESERVE);
      }
      return result(true, action === 'deposit' ? 'Kas dipindah ke simpanan. Bukan biaya.' : action === 'withdraw' ? 'Simpanan masuk ke kas. Bukan pendapatan.' : 'Pokok utang berkurang. Tanpa bunga atau biaya.');
    }
    function spawn() {
      if (s.requests.length >= 4) return false;
      const eligible = Object.keys(NEEDS).filter((persona) => s.cars.some((c) => suitability(c, { persona }, false).ok));
      const persona = pick(eligible), id = s.nextBookingId++;
      const r = request(id, persona);
      r.name = pick(NAMES); r.patience = r.maxPatience = 65 + rng() * 25;
      r.verification = rng() < .28 ? 'pending' : 'verified';
      // Mismatches are document evidence, never an inference from appearance.
      if (r.verification === 'pending' && rng() < .35) r.documents.contract = `RDA-${5000 + id}`;
      const cheapest = s.cars.filter((c) => suitability(c, r, false).ok).sort((a, b) => spec(a).rate - spec(b).rate)[0];
      r.orderType = rng() < .35 ? 'premium' : 'standard';
      r.payout = Math.round(spec(cheapest).rate * r.hours / 4 * (1 + rng() * .18) * (r.orderType === 'premium' ? 1.65 : 1) / 5000) * 5000;
      // Terms are sampled independently of clothing, persona, name and vehicle class.
      r.contract.route = rng() < .3 ? 'out-of-town' : 'local';
      r.contract.schedule = rng() < .25 ? 'tight' : 'flexible';
      r.contract.contact = rng() < .25 ? 'unconfirmed' : 'confirmed';
      r.contract.downPayment = r.orderType === 'premium' ? Math.floor(r.payout * .25 / 5000) * 5000 : 0;
      s.requests.push(r); emit('arrived', { requestId: id }); return true;
    }
    function returned(c) {
      const r = c.rental;
      if (!r) return;
      const receipt = receive(r.payment.balanceDue, `Pelunasan ${c.model} · BK-${r.id}`, 'rental', r.id);
      const o = r.outcome;
      r.payment.installmentsPaid += receipt.repayment;
      const recoveryCost = o.recoveryCost && spend(o.recoveryCost, `Pemulihan terlambat · BK-${r.id}`, 'recovery', 0, r.id) ? o.recoveryCost : 0;
      s.totalTrips++;
      s.rating = Math.round(clamp(s.rating + (r.prime ? .035 : -.02), 1, 5) * 1000) / 1000;
      c.clean = clamp(c.clean - o.wear.clean, 0, 100);
      c.fuel = clamp(c.fuel - o.wear.fuel, 0, 100);
      c.condition = clamp(c.condition - o.wear.condition, 0, 100);
      s.tripHistory.unshift({ bookingId: r.id, completedDay: s.day, model: c.model, plate: c.plate, name: r.name, outcome: o.kind, totalFare: r.payout, downPayment: r.payment.dpReceived, settlement: r.payment.balanceDue, recoveryCost, installmentsPaid: r.payment.installmentsPaid, installmentsKnown: r.payment.installmentsKnown });
      s.tripHistory.length = Math.min(s.tripHistory.length, 20);
      c.lastReport = o.kind === 'late' ? `Kembali terlambat · pemulihan Rp${recoveryCost.toLocaleString('id-ID')}. Cek bodi, kabin, dan BBM.` : 'Kembali normal. Cek bodi, kabin, dan BBM.';
      c.status = 'idle'; c.timer = 0; c.duration = 0; c.rental = null; c.needsInspection = true;
      emit('returned', { carId: c.id, amount: receipt.net - recoveryCost, outcome: o.kind, recoveryCost, balancePaid: r.payment.balanceDue });
    }
    function closeDay() {
      const bonus = s.dayRevenue >= goal(s) ? 125000 : 0;
      if (bonus) { s.cash += bonus; s.finance.day.bonus += bonus; log(bonus, 'Bonus target harian', 'bonus'); }
      emit('day', { day: s.day, revenue: s.dayRevenue, expenses: s.dayExpenses, bonus });
      s.day++; s.elapsed = 0; s.dayRevenue = 0; s.dayExpenses = 0;
      s.finance.day = emptyFinanceDay(); s.finance.partialDay = false;
    }
    function tick(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      let remaining = Math.min(dt, 3600);
      while (remaining > 1e-7) {
        const nextReturn = s.cars.reduce((next, c) => c.status === 'rented' ? Math.min(next, c.timer) : next, .25);
        const step = Math.min(nextReturn, remaining, DAY_SECONDS - s.elapsed);
        remaining -= step; s.elapsed += step;
        // A completion exactly at 08.00 belongs to the new day, just like its ETA.
        if (s.elapsed >= DAY_SECONDS - 1e-7) closeDay();
        const expired = [];
        for (const r of s.requests) { r.patience -= step; if (r.patience <= 0) expired.push(r.id); }
        if (expired.length) {
          s.requests = s.requests.filter((r) => !expired.includes(r.id)); s.missed += expired.length;
          s.rating = Math.round(clamp(s.rating - .035 * expired.length, 1, 5) * 1000) / 1000;
          emit('expired', { ids: expired });
        }
        for (const c of s.cars) {
          if (c.status === 'idle' || c.care?.phase === 'queued') continue;
          c.timer = Math.max(0, c.timer - step);
          if (c.timer > 1e-7) continue;
          if (c.status === 'rented') returned(c);
          else if (c.status === 'inspecting') {
            c.status = 'idle'; c.timer = 0; c.duration = 0; c.needsInspection = false; emit('inspected', { carId: c.id });
          } else if (c.care.phase === 'moving') {
            c.care.phase = 'working';
            const level = c.care.action === 'wash' ? s.upgrades.cleaner : c.care.action === 'service' ? s.upgrades.mechanic : 0;
            c.duration = CARE[c.care.action].duration / (1 + level * .3); c.timer = c.duration;
          } else if (c.care.phase === 'working') {
            c[CARE[c.care.action].stat] = 100; c.care.phase = 'returning'; c.duration = 2.4; c.timer = 2.4;
          } else {
            emit('cared', { carId: c.id, action: c.care.action }); c.status = 'idle'; c.timer = 0; c.duration = 0; c.care = null;
          }
        }
        promoteCare(); workers();
        s.spawnIn = Math.max(0, s.spawnIn - step);
        if (s.spawnIn <= 1e-7) { spawn(); s.spawnIn = 17 - s.upgrades.ads * 2 + rng() * 4; }
      }
    }
    return { get state() { return s; }, dispatch, verify, review, decline, inspect, maintain, unlock, buy, sell, hire, emergency, bank, tick, spawn, careCost, modelUnlocked, drainEvents() { return events.splice(0); }, replace(next) { if (!validate(next)) return false; s = next; events.length = 0; return true; } };
  }
  for (const collection of [MODELS, NEEDS, CARE, ZONES, TEAM]) { Object.values(collection).forEach(Object.freeze); Object.freeze(collection); }
  function returnEstimate(state, remaining) {
    const total = state.elapsed + remaining;
    const dayOffset = Math.max(0, Math.floor((total + 1e-7) / DAY_SECONDS));
    const seconds = Math.max(0, total - dayOffset * DAY_SECONDS);
    const minute = 480 + Math.floor(seconds * (720 / DAY_SECONDS) + 1e-7);
    return { day: state.day + dayOffset, time: `${String(Math.floor(minute / 60)).padStart(2, '0')}.${String(minute % 60).padStart(2, '0')}` };
  }
  return { VERSION, DAY_SECONDS, MAX_CARS, RESERVE, BANK, MAX_RECOVERY_COST, MODELS, NEEDS, CARE, ZONES, TEAM, createCar, createState, request, create, validate, migrate, bankQuote, financeSummary, riskInfo, suitability, findCar, ready, cleared, capacity, goal, clock, returnEstimate, salePrice };
});
