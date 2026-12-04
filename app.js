'use strict';

const SAVE_KEY = 'roda-rental-save-v1';
const SAVE_VERSION = 1;
const DAY_SECONDS = 120;
const MAX_CARS = 8;
const MAX_REQUESTS = 4;
const MAX_UPGRADE = 3;
const CASH_RESERVE = 200000;
const DAILY_BONUS = 125000;
const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const shortFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

const CAR_TYPES = {
  city: { label: 'City car / LCGC', models: ['Brio', 'Calya', 'Sigra'], seats: 4, price: 2400000, rate: 180000, color: '#cf7954', rank: 1 },
  mpv: { label: 'MPV keluarga', models: ['Avanza', 'Innova'], seats: 7, price: 3900000, rate: 275000, color: '#849575', rank: 2 },
  suv: { label: 'SUV / mewah', models: ['Fortuner', 'Pajero', 'BMW'], seats: 5, price: 6400000, rate: 420000, color: '#c4a265', rank: 3 }
};

const CARE = {
  wash: { label: 'Cuci', working: 'Sedang dicuci', stat: 'clean', threshold: 65, cost: 25000, duration: 5, icon: 'wash' },
  fuel: { label: 'Isi BBM', working: 'Sedang isi BBM', stat: 'fuel', threshold: 35, cost: 55000, duration: 3.5, icon: 'fuel' },
  service: { label: 'Servis', working: 'Sedang diservis', stat: 'condition', threshold: 55, cost: 95000, duration: 7, icon: 'tool' }
};

const TEAM = {
  ads: { label: 'Iklan lokal', icon: 'ads', price: 350000, description: 'Booking datang lebih sering. Jeda kedatangan berkurang 2,5 detik setiap naik level.' },
  cleaner: { label: 'Petugas cuci', icon: 'wash', price: 420000, description: 'Otomatis cuci saat bersih di bawah 65%. Biaya Rp18.000 per mobil. Naik level, kerja makin cepat.' },
  mechanic: { label: 'Mekanik siaga', icon: 'tool', price: 650000, description: 'Otomatis servis saat kondisi di bawah 55%. Biaya Rp85.000 per mobil. Naik level, kerja makin cepat.' }
};

const CUSTOMERS = ['Nadia Prameswari', 'Bima Saputra', 'Rani Kusuma', 'Dimas Pratama', 'Putri Maharani', 'Fajar Ramadhan', 'Salma Utami', 'Bagas Wicaksono', 'Tania Larasati', 'Agung Permana', 'Alya Safitri', 'Reza Mahendra'];
const TRIPS = ['Antar keluarga ke bandara', 'Liburan singkat ke Bogor', 'Acara keluarga di Bekasi', 'Kunjungan kerja ke Bandung', 'Jalan akhir pekan', 'Belanja perlengkapan usaha'];

let storageAvailable = true;
let discardedSave = false;
let state = loadState() || createState();
let activeTab = 'booking';
let fleetFilter = 'all';
let toastTimeout;
let lastFocusedElement;
let pointerHeld = false;
let renderPending = false;
let lastTick = performance.now();
let autosaveElapsed = 0;
const markupCache = new Map();
const $ = (id) => document.getElementById(id);
const dialog = $('game-dialog');
const lotCanvas = $('lot-canvas');
const lotContext = lotCanvas?.getContext('2d');
let selectedRequestId = null;
let highlightedCarId = null;
let sceneFeedbackTimeout;
let lastUrgentRequest = null;
const departures = new Map();
const arrivals = new Map();

function money(value) {
  return `${value < 0 ? '-' : ''}Rp${numberFormat.format(Math.abs(Math.round(value)))}`;
}

function shortMoney(value) {
  if (Math.abs(value) >= 1000000) return `Rp${shortFormat.format(value / 1000000)} jt`;
  if (Math.abs(value) >= 1000) return `Rp${shortFormat.format(value / 1000)} rb`;
  return money(value);
}

function signedMoney(value) {
  return `${value > 0 ? '+' : ''}${money(value)}`;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function icon(name, className = '') {
  return `<svg class="icon ${className}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function dayGoal(day = state.day) {
  return Math.min(4000000, 900000 + (day - 1) * 125000);
}

function businessLevel() {
  return 1 + Math.floor(state.totalRevenue / 2000000);
}

function clockText(elapsed = state.elapsed) {
  const minutes = 8 * 60 + Math.floor(clamp(elapsed / DAY_SECONDS, 0, 1) * 12 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}.${String(minutes % 60).padStart(2, '0')}`;
}

function createCar(type, id) {
  const models = CAR_TYPES[type].models;
  return {
    id, type, model: models[Math.floor((id - 1) / 2) % models.length], plate: `B ${1800 + id * 173} RDA`,
    clean: 100, fuel: 100, condition: 100,
    status: 'idle', timer: 0, duration: 0, rental: null, care: null
  };
}

function modelName(car) {
  const models = CAR_TYPES[car.type].models;
  return models.includes(car.model) ? car.model : models[Math.floor((car.id - 1) / 2) % models.length];
}

function vehicleShape(car) {
  const model = modelName(car);
  if (model === 'Brio') return { width: 60, length: 104, cabin: .54, style: 'hatch' };
  if (model === 'Calya' || model === 'Sigra') return { width: 62, length: 112, cabin: .62, style: 'lcgc' };
  if (model === 'Avanza') return { width: 68, length: 120, cabin: .61, style: 'mpv' };
  if (model === 'Innova') return { width: 72, length: 126, cabin: .58, style: 'premium-mpv' };
  if (model === 'Fortuner' || model === 'Pajero') return { width: 74, length: 128, cabin: .57, style: 'suv' };
  return { width: 70, length: 116, cabin: .53, style: 'luxury' };
}

function createState() {
  return {
    version: SAVE_VERSION, savedAt: Date.now(), cash: 1250000, rating: 4.8,
    day: 1, elapsed: 0, dayRevenue: 0, dayExpenses: 0, dayBonus: 0,
    dayTrips: 0, dayMissed: 0, totalRevenue: 0, totalTrips: 0,
    nextCarId: 3, nextBookingId: 3, nextLedgerId: 2, spawnIn: 13,
    tutorialDone: false, pendingSummary: null,
    upgrades: { ads: 0, cleaner: 0, mechanic: 0 },
    cars: [createCar('city', 1), createCar('mpv', 2)],
    requests: [
      { id: 1, name: CUSTOMERS[0], type: 'city', hours: 4, payout: 220000, trip: TRIPS[0], patience: 50, maxPatience: 50 },
      { id: 2, name: CUSTOMERS[1], type: 'mpv', hours: 6, payout: 410000, trip: TRIPS[1], patience: 55, maxPatience: 55 }
    ],
    ledger: [{ id: 1, label: 'Modal awal', amount: 1250000, day: 1, time: '08.00', kind: 'capital' }]
  };
}

// Only accept complete, internally consistent saves. Partial or old saves start a new game.
function validState(saved) {
  const numeric = (value, min = 0, max = 1e12) => Number.isFinite(value) && value >= min && value <= max;
  const integer = (value, min = 0, max = 1e9) => Number.isInteger(value) && numeric(value, min, max);
  const text = (value, max = 120) => typeof value === 'string' && value.length > 0 && value.length <= max;
  const known = (object, key) => typeof key === 'string' && Object.hasOwn(object, key);
  if (!saved || typeof saved !== 'object' || saved.version !== SAVE_VERSION) return false;
  if (!integer(saved.cash, 0, 1e12) || !numeric(saved.rating, 1, 5) || !integer(saved.day, 1, 100000)) return false;
  if (!numeric(saved.elapsed, 0, DAY_SECONDS) || !numeric(saved.spawnIn, 0, 30) || typeof saved.tutorialDone !== 'boolean') return false;
  if (!['dayRevenue', 'dayExpenses', 'dayBonus', 'totalRevenue'].every((key) => integer(saved[key], 0, 1e12))) return false;
  if (!['dayTrips', 'dayMissed', 'totalTrips', 'nextCarId', 'nextBookingId', 'nextLedgerId'].every((key) => integer(saved[key]))) return false;
  if (!saved.upgrades || !Object.keys(TEAM).every((key) => integer(saved.upgrades[key], 0, MAX_UPGRADE))) return false;
  if (!Array.isArray(saved.cars) || saved.cars.length < 1 || saved.cars.length > MAX_CARS) return false;
  const carIds = new Set();
  for (const car of saved.cars) {
    if (!car || !integer(car.id, 1) || carIds.has(car.id) || !known(CAR_TYPES, car.type) || !text(car.plate, 24)) return false;
    carIds.add(car.id);
    if (!['clean', 'fuel', 'condition'].every((key) => numeric(car[key], 0, 100))) return false;
    if (!['idle', 'rented', 'care'].includes(car.status) || !numeric(car.timer, 0, 120) || !numeric(car.duration, 0, 120)) return false;
    if (car.status === 'idle' && (car.timer !== 0 || car.duration !== 0 || car.rental !== null || car.care !== null)) return false;
    if (car.status !== 'idle' && (car.duration <= 0 || car.timer <= 0 || car.timer > car.duration)) return false;
    if (car.status === 'rented' && (!car.rental || car.care !== null || !text(car.rental.name, 60) || !integer(car.rental.payout, 1, 1e8) || typeof car.rental.prime !== 'boolean')) return false;
    if (car.status === 'care' && (!car.care || car.rental !== null || !known(CARE, car.care.action) || typeof car.care.automatic !== 'boolean')) return false;
  }
  if (saved.nextCarId <= Math.max(...carIds)) return false;
  if (!Array.isArray(saved.requests) || saved.requests.length > MAX_REQUESTS) return false;
  const bookingIds = new Set();
  for (const request of saved.requests) {
    if (!request || !integer(request.id, 1) || bookingIds.has(request.id) || !known(CAR_TYPES, request.type)) return false;
    bookingIds.add(request.id);
    if (!text(request.name, 60) || !text(request.trip) || ![4, 6, 8].includes(request.hours) || !integer(request.payout, 1, 1e8)) return false;
    if (!numeric(request.maxPatience, 1, 120) || !numeric(request.patience, 0.001, request.maxPatience)) return false;
  }
  if (saved.nextBookingId <= Math.max(0, ...bookingIds)) return false;
  if (!Array.isArray(saved.ledger) || saved.ledger.length > 40) return false;
  const ledgerIds = new Set();
  for (const entry of saved.ledger) {
    if (!entry || !integer(entry.id, 1) || ledgerIds.has(entry.id) || !text(entry.label, 150)) return false;
    ledgerIds.add(entry.id);
    if (!integer(Math.abs(entry.amount), 1, 1e12) || !integer(entry.day, 1, saved.day) || !/^\d{2}\.\d{2}$/.test(entry.time)) return false;
    if (!['capital', 'rental', 'care', 'upgrade', 'bonus'].includes(entry.kind)) return false;
  }
  if (saved.nextLedgerId <= Math.max(0, ...ledgerIds)) return false;
  if (saved.pendingSummary !== null) {
    const summary = saved.pendingSummary;
    if (!summary || summary.day !== saved.day || saved.elapsed !== DAY_SECONDS) return false;
    if (!['revenue', 'expenses', 'bonus', 'trips', 'missed', 'goal'].every((key) => integer(summary[key], 0, 1e12)) || !numeric(summary.rating, 1, 5)) return false;
  } else if (saved.elapsed === DAY_SECONDS) return false;
  return true;
}

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (validState(saved)) return saved;
    discardedSave = true;
  } catch (error) {
    if (error instanceof SyntaxError) discardedSave = true;
    else storageAvailable = false;
  }
  return null;
}

function updateSaveStatus() {
  $('save-status').classList.toggle('error', !storageAvailable);
  $('save-status').innerHTML = `${icon(storageAvailable ? 'check' : 'info')}<span>${storageAvailable ? 'Tersimpan otomatis' : 'Simpan tidak tersedia'}</span>`;
}

function saveState() {
  try {
    state.savedAt = Date.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
  updateSaveStatus();
}

function notify(message) {
  clearTimeout(toastTimeout);
  $('toast').textContent = message;
  $('toast').classList.add('show');
  toastTimeout = setTimeout(() => $('toast').classList.remove('show'), 3400);
}

function logTransaction(amount, label, kind) {
  state.ledger.unshift({ id: state.nextLedgerId++, amount, label, kind, day: state.day, time: clockText() });
  state.ledger = state.ledger.slice(0, 40);
}

function spend(amount, label, kind) {
  if (state.cash < amount) return false;
  state.cash -= amount;
  state.dayExpenses += amount;
  logTransaction(-amount, label, kind);
  return true;
}

function needsCare(car) {
  return Object.values(CARE).some((item) => car[item.stat] < item.threshold);
}

const LOT_SLOTS = [
  { x: 252, y: 330 }, { x: 468, y: 330 }, { x: 252, y: 500 }, { x: 468, y: 500 },
  { x: 252, y: 668 }, { x: 468, y: 668 }, { x: 128, y: 500 }, { x: 592, y: 500 }
];
const CUSTOMER_SPOTS = [
  { x: 89, y: 292 }, { x: 631, y: 292 }, { x: 89, y: 475 }, { x: 631, y: 475 }
];
const LOT_ZONES = {
  wash: { x: 100, y: 672, w: 125, h: 105, label: 'AREA CUCI' },
  fuel: { x: 520, y: 186, w: 140, h: 108, label: 'POM BENSIN' },
  service: { x: 520, y: 672, w: 140, h: 105, label: 'BENGKEL' }
};

function sceneTime() {
  return performance.now() / 1000;
}

function sceneSay(message) {
  $('scene-feedback').textContent = message;
  $('scene-feedback').classList.add('show');
  clearTimeout(sceneFeedbackTimeout);
  sceneFeedbackTimeout = setTimeout(() => $('scene-feedback').classList.remove('show'), 2800);
}

function showSceneFeedback(message) {
  if (!lotCanvas || document.hidden) return;
  sceneSay(message);
}

function closeScenePanels() {
  $('car-inspector').hidden = true;
  $('zone-panel').hidden = true;
}

function roundedPath(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function pathPolygon(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let index = 1; index < points.length; index++) ctx.lineTo(points[index][0], points[index][1]);
  ctx.closePath();
}

function drawLotBackground(ctx, time) {
  ctx.fillStyle = '#d9d3c7';
  ctx.fillRect(0, 0, 720, 920);
  ctx.fillStyle = '#c9c2b6';
  ctx.fillRect(0, 0, 720, 115);
  ctx.fillStyle = '#a9a99c';
  ctx.fillRect(0, 106, 720, 12);
  ctx.fillStyle = '#e1dbcF';
  ctx.fillRect(0, 118, 720, 610);

  // Concrete panels, joints, and worn asphalt specks make the lot read as a place.
  ctx.strokeStyle = '#c9c3b8';
  ctx.lineWidth = 2;
  for (const y of [150, 255, 390, 565, 724]) {
    ctx.beginPath(); ctx.moveTo(18, y); ctx.lineTo(702, y); ctx.stroke();
  }
  for (const x of [34, 685]) {
    ctx.beginPath(); ctx.moveTo(x, 120); ctx.lineTo(x, 727); ctx.stroke();
  }
  ctx.fillStyle = '#c6c1b6';
  for (let i = 0; i < 70; i++) {
    const x = (i * 97 + 39) % 700 + 10;
    const y = (i * 137 + 52) % 600 + 120;
    ctx.globalAlpha = .13 + (i % 4) * .025;
    ctx.beginPath(); ctx.ellipse(x, y, 2 + i % 3, 1 + i % 2, .2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Rental office with a striped awning and a simple Roda sign.
  ctx.fillStyle = '#8d8578'; ctx.fillRect(232, 40, 255, 75);
  ctx.fillStyle = '#eee5d5'; ctx.fillRect(244, 50, 231, 65);
  ctx.fillStyle = '#384c42'; ctx.fillRect(244, 50, 231, 12);
  ctx.fillStyle = '#fff5e4'; ctx.font = '700 13px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('RODA  /  SEWA MOBIL', 359, 59);
  ctx.fillStyle = '#bdd0c3'; ctx.fillRect(270, 70, 61, 36); ctx.fillRect(390, 70, 61, 36);
  ctx.fillStyle = '#715c47'; ctx.fillRect(343, 73, 32, 42);
  ctx.fillStyle = '#d8c29d'; ctx.fillRect(347, 77, 24, 4);
  ctx.fillStyle = '#a59d8e'; ctx.fillRect(213, 113, 292, 7);

  // Boundaries and marked parking bays.
  ctx.strokeStyle = '#f8f0dc'; ctx.lineWidth = 4; ctx.setLineDash([12, 8]);
  for (const slot of LOT_SLOTS) {
    ctx.beginPath(); ctx.moveTo(slot.x - 56, slot.y - 70); ctx.lineTo(slot.x - 56, slot.y + 70); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(slot.x + 56, slot.y - 70); ctx.lineTo(slot.x + 56, slot.y + 70); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = '#8d9185'; ctx.font = '700 10px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('PARKIR ARMADA', 253, 154);
  ctx.fillStyle = '#9c9b8c'; ctx.font = '700 9px system-ui';
  ctx.fillText('MOBIL KELUAR', 580, 345);
  ctx.fillText('MOBIL MASUK', 574, 557);
  ctx.strokeStyle = '#8b9084'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(637, 354); ctx.lineTo(637, 413); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(637, 562); ctx.lineTo(637, 617); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(637, 413); ctx.lineTo(630, 403); ctx.moveTo(637, 413); ctx.lineTo(644, 403); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(637, 617); ctx.lineTo(630, 607); ctx.moveTo(637, 617); ctx.lineTo(644, 607); ctx.stroke();

  // The entrance road uses a different material and interrupted center markings.
  ctx.fillStyle = '#777b71'; ctx.fillRect(0, 746, 720, 174);
  ctx.fillStyle = '#62685f'; ctx.fillRect(0, 746, 720, 8);
  ctx.fillStyle = '#d1c5aa';
  for (let i = 0; i < 7; i++) ctx.fillRect(57 + i * 104, 831, 58, 4);
  ctx.fillStyle = '#aeb09f'; ctx.fillRect(0, 729, 720, 17);
  ctx.strokeStyle = '#e9e1cd'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(25, 729); ctx.lineTo(690, 729); ctx.stroke();
  ctx.fillStyle = '#e6decb'; ctx.font = '700 9px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('JL. MELATI  /  BLOK B', 20, 899);
  ctx.fillStyle = '#73786f'; ctx.fillRect(30, 173, 115, 5);
  ctx.fillRect(30, 180, 4, 27); ctx.fillRect(141, 180, 4, 27);
  ctx.fillStyle = '#657c62'; ctx.fillRect(35, 178, 105, 23);
  ctx.fillStyle = '#fff7e8'; ctx.font = '700 9px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('AREA CUCI', 87, 193);
  drawPerson(ctx, 515, 143, { shirt: '#eee1cb', bottom: '#514a40', skin: '#a96e4d', hair: '#302820', extra: 'hijab' }, time, .66);

  drawFuelPump(ctx, 592, 226, time);
  drawServiceShed(ctx, 590, 700);
  drawWashBubbles(ctx, time);
}

function drawFuelPump(ctx, x, y, time) {
  ctx.fillStyle = '#b7b0a2'; ctx.fillRect(x - 31, y + 39, 63, 5);
  ctx.fillStyle = '#eee8db'; roundedPath(ctx, x - 23, y - 25, 46, 67, 6); ctx.fill();
  ctx.fillStyle = '#b45132'; roundedPath(ctx, x - 17, y - 20, 34, 10, 3); ctx.fill();
  ctx.fillStyle = '#35483e'; roundedPath(ctx, x - 14, y - 4, 28, 17, 3); ctx.fill();
  ctx.fillStyle = '#e0b777'; ctx.font = '700 8px system-ui'; ctx.textAlign = 'center'; ctx.fillText('BBM', x, y + 7);
  ctx.strokeStyle = '#464a43'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + 22, y - 9); ctx.bezierCurveTo(x + 43, y - 5, x + 22, y + 25, x + 39, y + 28); ctx.stroke();
  ctx.fillStyle = '#71695c'; ctx.fillRect(x + 36, y + 23, 7, 12);
  ctx.fillStyle = '#d7cfbf'; ctx.font = '700 8px system-ui'; ctx.fillText('POM MINI', x, y + 58);
  const bob = Math.sin(time * 3) * 2;
  ctx.fillStyle = '#d3a15e'; ctx.beginPath(); ctx.arc(x - 30, y - 33 + bob, 3, 0, Math.PI * 2); ctx.fill();
}

function drawServiceShed(ctx, x, y) {
  ctx.fillStyle = '#9d9688'; ctx.fillRect(x - 54, y - 29, 108, 57);
  ctx.fillStyle = '#5e5549'; ctx.fillRect(x - 48, y - 24, 96, 51);
  ctx.fillStyle = '#b45132'; ctx.fillRect(x - 52, y - 34, 104, 12);
  ctx.fillStyle = '#fff2df'; ctx.font = '700 9px system-ui'; ctx.textAlign = 'center'; ctx.fillText('BENGKEL', x, y - 26);
  ctx.fillStyle = '#d6c8ac'; ctx.fillRect(x - 39, y - 12, 78, 36);
  ctx.fillStyle = '#77806d'; ctx.fillRect(x - 33, y - 7, 66, 29);
  ctx.fillStyle = '#dcd2be'; ctx.fillRect(x - 50, y + 29, 100, 4);
}

function drawWashBubbles(ctx, time) {
  const active = state.cars.some((car) => car.status === 'care' && car.care.action === 'wash');
  if (!active) return;
  ctx.strokeStyle = '#e9f4f2'; ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const x = 44 + ((i * 23 + Math.floor(time * 12)) % 117);
    const y = 162 + ((i * 37 + Math.floor(time * 18)) % 48);
    ctx.beginPath(); ctx.arc(x, y, 2 + i % 3, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawCarSprite(ctx, car, x, y, options = {}) {
  const time = sceneTime();
  const { width, length, cabin, style } = vehicleShape(car);
  const selected = options.selected || false;
  const working = car.status === 'care';
  const dirt = 1 - car.clean / 100;
  const damage = 1 - car.condition / 100;
  const color = CAR_TYPES[car.type].color;
  const paint = car.clean < 40 ? '#918b7b' : color;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, .84);
  ctx.rotate(-.19);
  if (selected) {
    ctx.fillStyle = '#f6d282';
    ctx.globalAlpha = .22 + Math.sin(time * 6) * .06;
    ctx.beginPath(); ctx.ellipse(0, 0, width * .88, length * .62, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#35372f';
  ctx.beginPath(); ctx.ellipse(5, length * .31 + 11, width * .75, length * .3, 0, 0, Math.PI * 2); ctx.fill();
  if (selected) {
    ctx.strokeStyle = '#f8bd4e'; ctx.lineWidth = 4; ctx.setLineDash([10, 7]);
    ctx.beginPath(); ctx.ellipse(0, 0, width * .8, length * .57, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  // Four individual tires remain visible outside the body silhouette.
  const wheelY = length * .28;
  for (const side of [-1, 1]) for (const frontBack of [-1, 1]) {
    const wx = side * (width * .47);
    const wy = frontBack * wheelY;
    ctx.fillStyle = '#242924';
    roundedPath(ctx, wx - 7, wy - 12, 14, 24, 5); ctx.fill();
    ctx.fillStyle = '#697068'; roundedPath(ctx, wx - 3, wy - 7, 6, 14, 2); ctx.fill();
  }
  ctx.fillStyle = '#131816';
  ctx.beginPath();
  ctx.moveTo(-width * .34, -length * .48); ctx.quadraticCurveTo(-width * .49, -length * .39, -width * .49, -length * .28);
  ctx.lineTo(-width * .48, length * .34); ctx.quadraticCurveTo(-width * .47, length * .47, -width * .32, length * .49);
  ctx.lineTo(width * .32, length * .49); ctx.quadraticCurveTo(width * .47, length * .46, width * .48, length * .34);
  ctx.lineTo(width * .49, -length * .28); ctx.quadraticCurveTo(width * .49, -length * .4, width * .34, -length * .48); ctx.closePath(); ctx.fill();
  const bodyPath = () => {
    ctx.beginPath(); ctx.moveTo(-width * .34, -length * .48);
    ctx.quadraticCurveTo(-width * .45, -length * .44, -width * .43, -length * .29);
    ctx.lineTo(-width * .44, length * .33); ctx.quadraticCurveTo(-width * .42, length * .47, -width * .28, length * .48);
    ctx.lineTo(width * .28, length * .48); ctx.quadraticCurveTo(width * .43, length * .46, width * .44, length * .32);
    ctx.lineTo(width * .43, -length * .28); ctx.quadraticCurveTo(width * .43, -length * .44, width * .31, -length * .48); ctx.closePath();
  };
  bodyPath();
  ctx.fillStyle = paint; ctx.fill();
  ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 2; ctx.stroke();
  // Sculpted hood, bumper lines, side mirrors, and window edges give each car depth.
  ctx.fillStyle = '#ffffff20';
  ctx.beginPath(); ctx.moveTo(-width * .33, -length * .43); ctx.lineTo(width * .31, -length * .43); ctx.lineTo(width * .38, -length * .32); ctx.lineTo(-width * .39, -length * .32); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2c3635';
  ctx.beginPath(); ctx.moveTo(-width * cabin * .46, -length * .29); ctx.quadraticCurveTo(0, -length * .37, width * cabin * .46, -length * .29);
  ctx.lineTo(width * cabin * .43, -length * .04); ctx.lineTo(-width * cabin * .43, -length * .04); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#516567';
  ctx.beginPath(); ctx.moveTo(-width * cabin * .4, -length * .27); ctx.lineTo(-3, -length * .3); ctx.lineTo(-3, -length * .08); ctx.lineTo(-width * cabin * .41, -length * .08); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(3, -length * .3); ctx.lineTo(width * cabin * .4, -length * .27); ctx.lineTo(width * cabin * .41, -length * .08); ctx.lineTo(3, -length * .08); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#49595a';
  ctx.beginPath(); ctx.moveTo(-width * cabin * .41, length * .03); ctx.lineTo(width * cabin * .41, length * .03); ctx.lineTo(width * cabin * .4, length * .22); ctx.lineTo(-width * cabin * .4, length * .22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8fa2a0'; ctx.globalAlpha = .52;
  ctx.fillRect(-2, -length * .28, 4, length * .18); ctx.fillRect(-2, length * .05, 4, length * .15);
  ctx.globalAlpha = 1;
  if (style === 'premium-mpv' || style === 'suv' || style === 'luxury') {
    ctx.strokeStyle = style === 'luxury' ? '#d5c18c' : '#aeb9b1'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-width * .36, -length * .01); ctx.lineTo(width * .36, -length * .01); ctx.stroke();
    ctx.fillStyle = '#202a28'; ctx.fillRect(-width * .39, length * .12, width * .78, 4);
  }
  // Lamps and Indonesian B-series plates. No marque badges or logos are drawn.
  ctx.fillStyle = '#fff0bb'; roundedPath(ctx, -width * .34, -length * .45, width * .18, 5, 2); ctx.fill();
  roundedPath(ctx, width * .16, -length * .45, width * .18, 5, 2); ctx.fill();
  ctx.fillStyle = '#d76d4f'; roundedPath(ctx, -width * .3, length * .42, width * .2, 6, 2); ctx.fill();
  roundedPath(ctx, width * .1, length * .42, width * .2, 6, 2); ctx.fill();
  ctx.fillStyle = '#f7f0df'; roundedPath(ctx, -14, length * .46, 28, 8, 2); ctx.fill();
  ctx.fillStyle = '#28322d'; ctx.font = '700 5px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('B', 0, length * .46 + 4);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#272c28'; ctx.font = '700 8px system-ui'; ctx.fillText(modelName(car), 0, length * .66);
  if (dirt > .12 || damage > .2) {
    const seed = car.id * 31;
    ctx.globalAlpha = Math.min(.57, dirt * .52);
    ctx.fillStyle = '#746f62';
    for (let i = 0; i < 12; i++) {
      const dx = Math.sin(seed + i * 4.8) * width * .33;
      const dy = Math.cos(seed + i * 2.7) * length * .37;
      ctx.beginPath(); ctx.ellipse(dx, dy, 2 + (i % 3), 1.3 + i % 2, i, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (damage > .25) {
    ctx.strokeStyle = '#4c382e'; ctx.lineWidth = 1.5; ctx.globalAlpha = Math.min(.85, damage);
    ctx.beginPath(); ctx.moveTo(-width * .34, length * .27); ctx.lineTo(-width * .12, length * .29); ctx.lineTo(-width * .18, length * .32); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(width * .28, -length * .18); ctx.lineTo(width * .36, -length * .13); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (working && car.care.action === 'wash') {
    ctx.strokeStyle = '#c9e9e8'; ctx.lineWidth = 2; ctx.globalAlpha = .8;
    for (let i = 0; i < 5; i++) {
      const dx = Math.sin(time * 4 + i * 3) * width * .4;
      const dy = Math.cos(time * 3 + i * 2) * length * .36;
      ctx.beginPath(); ctx.arc(dx, dy, 3 + i % 3, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (selected) {
    ctx.strokeStyle = '#b1512d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, width * .96, length * .66, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function personPalette(request, index) {
  const roles = [
    { label: 'Keluarga mudik', shirt: '#527563', bottom: '#d4bd99', skin: '#a96e4d', hair: '#312a25', extra: 'family' },
    { label: 'Pebisnis', shirt: '#344b66', bottom: '#4d4841', skin: '#b77b59', hair: '#302b27', extra: 'briefcase' },
    { label: 'Ibu & anak', shirt: '#a45d4f', bottom: '#514a41', skin: '#b67958', hair: '#3a2d28', extra: 'child' },
    { label: 'Wisatawan', shirt: '#c19c54', bottom: '#657064', skin: '#b87958', hair: '#382c25', extra: 'bag' },
    { label: 'Pengantin', shirt: '#eee2cb', bottom: '#a28e75', skin: '#b97c5c', hair: '#352b26', extra: 'bride' },
    { label: 'Tamu VIP', shirt: '#383934', bottom: '#48423b', skin: '#96674d', hair: '#262522', extra: 'vip' },
    { label: 'Penipu', shirt: '#66836e', bottom: '#59554b', skin: '#ad7254', hair: '#2f2925', extra: 'scammer' },
    { label: 'Pelanggan', shirt: '#a76754', bottom: '#635849', skin: '#b67a59', hair: '#322923', extra: 'hijab' }
  ];
  return roles[(request.id - 1 + index * 0) % roles.length];
}

function drawPerson(ctx, x, y, role, time, scale = 1) {
  const bob = Math.sin(time * 4 + x * .03) * 1.6;
  ctx.save(); ctx.translate(x, y + bob); ctx.scale(scale, scale);
  ctx.fillStyle = '#423a32'; ctx.globalAlpha = .2;
  ctx.beginPath(); ctx.ellipse(2, 36, 20, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = role.bottom; roundedPath(ctx, -10, 14, 8, 20, 3); ctx.fill(); roundedPath(ctx, 2, 14, 8, 20, 3); ctx.fill();
  ctx.fillStyle = '#4e4439'; roundedPath(ctx, -11, 31, 10, 5, 2); ctx.fill(); roundedPath(ctx, 2, 31, 10, 5, 2); ctx.fill();
  ctx.fillStyle = role.shirt; roundedPath(ctx, -14, -5, 28, 22, 7); ctx.fill();
  ctx.fillStyle = role.skin; ctx.beginPath(); ctx.arc(0, -14, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = role.hair; ctx.beginPath(); ctx.arc(0, -18, 9, Math.PI, 0); ctx.lineTo(9, -15); ctx.quadraticCurveTo(2, -21, -9, -14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#211f1a'; ctx.beginPath(); ctx.arc(3, -14, 1, 0, Math.PI * 2); ctx.fill();
  if (role.extra === 'hijab' || role.extra === 'child') {
    ctx.fillStyle = role.extra === 'hijab' ? '#e5c8a0' : '#d9ba8d';
    ctx.beginPath(); ctx.arc(0, -14, 10, Math.PI * 1.03, Math.PI * 1.98); ctx.lineTo(10, -2); ctx.lineTo(5, 2); ctx.lineTo(-10, -3); ctx.closePath(); ctx.fill();
  }
  if (role.extra === 'briefcase') {
    ctx.fillStyle = '#785a3e'; roundedPath(ctx, 12, 7, 12, 13, 2); ctx.fill();
    ctx.strokeStyle = '#dbc69e'; ctx.lineWidth = 1.4; ctx.strokeRect(15, 4, 6, 4);
  } else if (role.extra === 'bag' || role.extra === 'tourist') {
    ctx.fillStyle = '#856746'; roundedPath(ctx, 12, 1, 9, 17, 3); ctx.fill();
    ctx.strokeStyle = '#503f2e'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(16, 3, 5, Math.PI, Math.PI * 2); ctx.stroke();
    if (role.extra === 'tourist') { ctx.fillStyle = '#eee4d0'; ctx.beginPath(); ctx.ellipse(0, -25, 14, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(-8, -31, 16, 6); }
  } else if (role.extra === 'scammer') {
    ctx.fillStyle = '#f4e5c8'; roundedPath(ctx, 12, 2, 11, 14, 2); ctx.fill();
    ctx.strokeStyle = '#a45d4f'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(14, 7); ctx.lineTo(21, 7); ctx.stroke();
  } else if (role.extra === 'vip') {
    ctx.strokeStyle = '#383934'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-8, -5); ctx.lineTo(-15, 18); ctx.moveTo(8, -5); ctx.lineTo(15, 18); ctx.stroke();
    ctx.fillStyle = '#d4bd88'; ctx.fillRect(-4, -2, 8, 4);
  } else if (role.extra === 'bride') {
    ctx.fillStyle = '#fff8e9'; ctx.beginPath(); ctx.moveTo(-8, 8); ctx.lineTo(8, 8); ctx.lineTo(18, 27); ctx.lineTo(-19, 27); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4ead7'; ctx.beginPath(); ctx.arc(0, -27, 8, Math.PI, 0); ctx.fill();
  } else if (role.extra === 'family') {
    ctx.fillStyle = '#d4bd99'; roundedPath(ctx, -23, 4, 8, 12, 2); ctx.fill();
    ctx.strokeStyle = '#796543'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(-19, 6, 4, Math.PI, Math.PI * 2); ctx.stroke();
  }
  if (Math.floor(time * 2 + x) % 6 === 0) {
    ctx.strokeStyle = role.skin; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(11, 1); ctx.lineTo(16, -5 + Math.sin(time * 8) * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawStaff(ctx, car, slot, time) {
  if (car.status !== 'care') return;
  const action = car.care.action;
  const start = LOT_ZONES[action];
  const target = slot || { x: 350, y: 550 };
  const phase = (time * .28 + car.id * .27) % 1;
  const x = start.x + start.w / 2 + (target.x - (start.x + start.w / 2)) * phase;
  const y = start.y + start.h / 2 + (target.y - (start.y + start.h / 2)) * phase;
  const uniform = action === 'service' ? '#48566a' : action === 'fuel' ? '#d4a761' : '#62806a';
  drawPerson(ctx, x, y, { shirt: uniform, bottom: '#3b413a', skin: '#a96e4d', hair: '#302820', extra: 'worker' }, time, .72);
  if (action === 'service') {
    ctx.fillStyle = '#e3bd5d'; ctx.save(); ctx.translate(x + 13, y + 5); ctx.rotate(time * 3); ctx.fillRect(-1, -8, 3, 16); ctx.fillRect(-6, -5, 13, 3); ctx.restore();
  } else if (action === 'fuel') {
    ctx.strokeStyle = '#272b27'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 10, y); ctx.lineTo(x + 15, y - 10); ctx.stroke();
  }
}

function drawCustomer(ctx, request, index, time) {
  const spot = CUSTOMER_SPOTS[index];
  if (!spot) return;
  const selected = selectedRequestId === request.id;
  const role = personPalette(request, index);
  if (selected) {
    ctx.fillStyle = '#f5d28b'; ctx.globalAlpha = .27 + Math.sin(time * 7) * .06;
    ctx.beginPath(); ctx.ellipse(spot.x, spot.y + 14, 48, 56, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }
  drawPerson(ctx, spot.x, spot.y, role, time, .88);
  const label = role.label;
  ctx.font = '700 10px system-ui'; ctx.textAlign = 'center';
  const width = Math.max(68, ctx.measureText(label).width + 15);
  roundedPath(ctx, spot.x - width / 2, spot.y - 58, width, 20, 5);
  ctx.fillStyle = request.patience <= 10 ? '#ad482e' : selected ? '#35483e' : '#fff8ed'; ctx.fill();
  ctx.fillStyle = request.patience <= 10 || selected ? '#fffaf0' : '#353b32'; ctx.textBaseline = 'middle';
  ctx.fillText(label, spot.x, spot.y - 48);
  ctx.fillStyle = '#4e564e'; ctx.font = '700 7px system-ui'; ctx.fillText(`BK-${String(request.id).padStart(3, '0')} · ${Math.ceil(request.patience)}s`, spot.x, spot.y - 35);
  ctx.textBaseline = 'alphabetic';
  if (selected) {
    ctx.strokeStyle = '#b1512d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(spot.x, spot.y - 17, 43, .15, Math.PI * 1.65); ctx.stroke();
  }
}

function drawZoneLabel(ctx, name, zone, active) {
  ctx.strokeStyle = active ? '#b1512d' : '#9a927f'; ctx.lineWidth = active ? 3 : 2;
  ctx.setLineDash(active ? [] : [6, 5]);
  ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
  ctx.setLineDash([]);
  ctx.fillStyle = active ? '#b1512d' : '#77766b'; ctx.font = '800 9px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(name, zone.x + zone.w / 2, zone.y + zone.h + 12);
}

function renderLot() {
  if (!lotContext || !lotCanvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = 720, height = 820;
  const backingWidth = Math.round(width * dpr), backingHeight = Math.round(height * dpr);
  if (lotCanvas.width !== backingWidth || lotCanvas.height !== backingHeight) {
    lotCanvas.width = backingWidth; lotCanvas.height = backingHeight;
  }
  const ctx = lotContext;
  ctx.setTransform(dpr, 0, 0, dpr * (height / 920), 0, 0);
  const time = sceneTime();
  drawLotBackground(ctx, time);
  for (const [name, zone] of Object.entries(LOT_ZONES)) drawZoneLabel(ctx, zone.label, zone, $('zone-panel').dataset.zone === name);

  const selectedRequest = state.requests.find((request) => request.id === selectedRequestId);
  const selectedMatchId = selectedRequest ? findCar(selectedRequest.type)?.id ?? null : null;
  state.cars.forEach((car, index) => {
    const slot = LOT_SLOTS[index] || LOT_SLOTS[LOT_SLOTS.length - 1];
    let x = slot.x, y = slot.y;
    const departure = departures.get(car.id);
    if (departure) {
      const progress = clamp((performance.now() - departure.started) / departure.duration, 0, 1);
      const eased = progress * progress * (3 - 2 * progress);
      x += (656 - slot.x) * eased;
      y += (395 - slot.y) * eased;
      if (progress >= 1) departures.delete(car.id);
    } else if (car.status === 'rented') {
      x = -70 - (car.id % 2) * 55;
      y = 375 + (car.id % 2) * 145;
    } else if (arrivals.has(car.id)) {
      const arrival = arrivals.get(car.id);
      const progress = clamp((performance.now() - arrival.started) / arrival.duration, 0, 1);
      const eased = progress * progress * (3 - 2 * progress);
      x = 730 + (slot.x - 730) * eased;
      y = 410 + (slot.y - 410) * eased;
      if (progress >= 1) arrivals.delete(car.id);
    }
    if (departures.has(car.id) || arrivals.has(car.id)) {
      ctx.fillStyle = '#4d514a'; ctx.font = '700 8px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(departures.has(car.id) ? 'KELUAR' : 'MASUK', x, y - 63);
    }
    if (car.status !== 'rented' || departures.has(car.id)) {
      drawCarSprite(ctx, car, x, y, { selected: highlightedCarId === car.id || selectedMatchId === car.id });
      if (car.status === 'idle' && needsCare(car)) {
        ctx.fillStyle = '#ad482e'; ctx.beginPath(); ctx.arc(x + 35, y - 57, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff8ed'; ctx.font = '800 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('!', x + 35, y - 53);
      }
    }
    drawStaff(ctx, car, slot, time);
  });

  state.requests.forEach((request, index) => drawCustomer(ctx, request, index, time));
  if (state.requests.length === 0) {
    ctx.fillStyle = '#65695f'; ctx.font = '700 13px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('Menunggu pelanggan berikutnya', 360, 451);
  }
  ctx.fillStyle = '#4b554b'; ctx.font = '700 9px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('TAP MOBIL / PELANGGAN / ZONA', 360, 714);
}

function lotAnimationLoop(now) {
  if (!lotContext) return;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (now - (lotAnimationLoop.lastDraw || 0) < 32) {
    if (!document.hidden && !dialog.open && !reducedMotion) requestAnimationFrame(lotAnimationLoop);
    return;
  }
  lotAnimationLoop.lastDraw = now;
  renderLot();
  const moving = !reducedMotion && (departures.size || arrivals.size || state.cars.some((car) => car.status === 'care' || (car.status === 'idle' && needsCare(car))) || state.requests.length);
  if (moving && !document.hidden && !dialog.open) requestAnimationFrame(lotAnimationLoop);
}

function drawSceneNow() {
  if (!lotContext) return;
  if (drawSceneNow.raf) return;
  drawSceneNow.raf = requestAnimationFrame((time) => {
    drawSceneNow.raf = 0;
    lotAnimationLoop(time);
  });
}

function slotForCar(car) {
  const index = state.cars.findIndex((item) => item.id === car.id);
  return LOT_SLOTS[index] || LOT_SLOTS[LOT_SLOTS.length - 1];
}

function carHitAt(x, y) {
  return [...state.cars].reverse().find((car) => {
    if (car.status === 'rented' && !departures.has(car.id)) return false;
    const slot = slotForCar(car);
    return Math.abs(x - slot.x) < 68 && Math.abs(y - slot.y) < 85;
  });
}

function customerHitAt(x, y) {
  return state.requests.find((request, index) => {
    const spot = CUSTOMER_SPOTS[index];
    return spot && Math.abs(x - spot.x) < 52 && Math.abs(y - spot.y) < 62;
  });
}

function zoneHitAt(x, y) {
  return Object.entries(LOT_ZONES).find(([, zone]) => x >= zone.x - 15 && x <= zone.x + zone.w + 15 && y >= zone.y - 15 && y <= zone.y + zone.h + 17)?.[0];
}

function selectCustomer(request) {
  if (!request) return;
  selectedRequestId = request.id;
  highlightedCarId = findCar(request.type)?.id ?? null;
  $('scene-hint').textContent = highlightedCarId ? 'TAP MOBIL YANG MENYALA UNTUK KIRIM' : 'BELUM ADA MOBIL COCOK, RAWAT ARMADA DULU';
  closeScenePanels();
  showSceneFeedback(highlightedCarId ? `Booking ${String(request.id).padStart(3, '0')} · ${modelName(state.cars.find((car) => car.id === highlightedCarId))} cocok` : 'Belum ada mobil siap yang cocok');
  drawSceneNow();
  renderRequests();
}

function inspectCar(car) {
  if (!car) return;
  highlightedCarId = car.id;
  selectedRequestId = null;
  $('scene-hint').textContent = car.status === 'rented' ? 'MOBIL KEMBALI OTOMATIS SAAT WAKTU HABIS' : car.status === 'care' ? 'STAFF SEDANG MENANGANI MOBIL INI' : 'PILIH ZONA ATAU RAWAT MOBIL INI';
  $('zone-panel').hidden = true;
  $('car-inspector').innerHTML = carInspectorMarkup(car);
  $('car-inspector').hidden = false;
  drawSceneNow();
}

function renderZonePanel(zoneName) {
  const item = CARE[zoneName];
  if (!item) return;
  $('car-inspector').hidden = true;
  $('zone-panel').dataset.zone = zoneName;
  const cars = state.cars.filter((car) => car.status === 'idle' && car[item.stat] < 100);
  $('zone-panel').innerHTML = `<div class="zone-panel-head"><div><p>ZONA ${item.label.toUpperCase()}</p><h3>${item.label} mobil</h3></div><button class="inspector-close" type="button" data-action="close-scene" aria-label="Tutup zona">${icon('close')}</button></div>${cars.length ? `<div class="zone-car-list">${cars.map((car) => {
    const level = Math.round(car[item.stat]);
    const needed = level < item.threshold;
    const cost = maintenanceCost(zoneName);
    const enabled = state.cash >= cost;
    const status = zoneName === 'wash' ? `${level}% bersih` : zoneName === 'fuel' ? `${level}% BBM` : `${level}% kondisi`;
    const worker = (zoneName === 'wash' && state.upgrades.cleaner) || (zoneName === 'service' && state.upgrades.mechanic);
    return `<button class="zone-car-option" type="button" data-action="care" data-id="${car.id}" data-care="${zoneName}" ${!enabled ? 'disabled' : ''}><span><strong>${escapeHTML(modelName(car))} · ${escapeHTML(car.plate)}</strong><small>${status}${needed ? ' · perlu segera' : ''}${worker ? ' · petugas tersedia otomatis' : ''}</small></span><b>${money(cost)}</b></button>`;
  }).join('')}</div>` : '<p class="empty-state-copy">Tidak ada mobil yang bisa ditangani di zona ini.</p>'}`;
  $('zone-panel').hidden = false;
  drawSceneNow();
}

function scenePointer(event) {
  const rect = lotCanvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width * 720;
  const y = (event.clientY - rect.top) / rect.height * 920;
  const customer = customerHitAt(x, y);
  if (customer) return selectCustomer(customer);
  const car = carHitAt(x, y);
  if (car) {
    if (selectedRequestId && isReady(car)) {
      const request = state.requests.find((item) => item.id === selectedRequestId);
      if (request && CAR_TYPES[car.type].rank >= CAR_TYPES[request.type].rank) {
        departures.set(car.id, { started: performance.now(), duration: 1050 });
        showSceneFeedback(`${modelName(car)} berangkat ke pelanggan`);
        drawSceneNow();
        return acceptBooking(request.id, car.id);
      }
      sceneSay('Kelas mobil ini belum cukup untuk booking tersebut.');
      return;
    }
    inspectCar(car);
    return;
  }
  const zone = zoneHitAt(x, y);
  if (zone) {
    renderZonePanel(zone);
    if (zone === 'wash' && state.upgrades.cleaner) showSceneFeedback('Petugas cuci siap bekerja');
    else if (zone === 'service' && state.upgrades.mechanic) showSceneFeedback('Mekanik siaga di bengkel');
    else showSceneFeedback(`${CARE[zone].label}: pilih mobil yang akan ditangani`);
  } else if (selectedRequestId) {
    selectedRequestId = null;
    highlightedCarId = null;
    $('scene-hint').textContent = 'TAP PELANGGAN, LALU MOBIL COCOK';
    drawSceneNow();
  }
}

function carInspectorMarkup(car) {
  const status = fleetStatus(car);
  const stats = [['Bersih', car.clean, 65], ['BBM', car.fuel, 35], ['Kondisi', car.condition, 55]];
  const meterMarkup = stats.map(([label, value, threshold]) => `<span class="inspector-meter ${value < threshold ? 'low' : ''}"><span>${label}</span><strong>${Math.round(value)}%</strong><i><span style="width:${value}%"></span></i></span>`).join('');
  const controls = car.status === 'idle' ? `<div class="inspector-actions">${Object.entries(CARE).map(([action, item]) => {
    const cost = maintenanceCost(action);
    const full = car[item.stat] >= 100;
    const affordable = state.cash >= cost;
    return `<button class="care-button ${car[item.stat] < item.threshold ? 'needed' : ''}" type="button" data-action="care" data-id="${car.id}" data-care="${action}" ${full || !affordable ? 'disabled' : ''}><span>${icon(item.icon)}${item.label}</span><small>${full ? 'Prima' : money(cost)}</small></button>`;
  }).join('')}</div>` : `<p class="inspector-note">${car.status === 'rented' ? `Bersama ${escapeHTML(car.rental.name)} · kembali dalam ${Math.ceil(car.timer)} detik` : `${status.label}${car.care.automatic ? ' oleh staff' : ''} · ${Math.ceil(car.timer)} detik lagi`}</p>`;
  return `<div class="inspector-head"><div><h3>${escapeHTML(modelName(car))} · ${escapeHTML(car.plate)}</h3><p>${escapeHTML(status.label)} · ${CAR_TYPES[car.type].seats} kursi</p></div><button class="inspector-close" type="button" data-action="close-scene" aria-label="Tutup detail mobil">${icon('close')}</button></div><div class="inspector-meters">${meterMarkup}</div>${controls}`;
}

function isReady(car) {
  return car.status === 'idle' && !needsCare(car);
}

function findCar(type) {
  return state.cars.filter((car) => isReady(car) && CAR_TYPES[car.type].rank >= CAR_TYPES[type].rank)
    .sort((a, b) => CAR_TYPES[a.type].rank - CAR_TYPES[b.type].rank || (b.clean + b.condition) - (a.clean + a.condition))[0];
}

function maintenanceCost(action) {
  if (action === 'wash' && state.upgrades.cleaner > 0) return 18000;
  if (action === 'service' && state.upgrades.mechanic > 0) return 85000;
  return CARE[action].cost;
}

function maintenanceDuration(action) {
  if (action === 'wash') return CARE.wash.duration / (1 + state.upgrades.cleaner * 0.6);
  if (action === 'service') return CARE.service.duration / (1 + state.upgrades.mechanic * 0.7);
  return CARE[action].duration;
}

function acceptBooking(id, preferredCarId = null) {
  const request = state.requests.find((item) => item.id === id);
  if (!request) return notify('Booking ini sudah tidak ada di antrean.');
  const preferred = preferredCarId === null ? null : state.cars.find((item) => item.id === preferredCarId);
  const car = preferred && isReady(preferred) && CAR_TYPES[preferred.type].rank >= CAR_TYPES[request.type].rank ? preferred : findCar(request.type);
  if (!car) return notify('Belum ada mobil yang cocok. Rawat armada dulu.');
  car.status = 'rented';
  car.duration = request.hours * 4;
  car.timer = car.duration;
  car.rental = { name: request.name, payout: request.payout, prime: car.clean >= 85 && car.fuel >= 60 && car.condition >= 75 };
  state.requests = state.requests.filter((item) => item.id !== id);
  selectedRequestId = null;
  highlightedCarId = null;
  closeScenePanels();
  state.tutorialDone = true;
  notify(`Booking diterima. ${car.plate} kembali dalam ${Math.ceil(car.timer)} detik.`);
  saveState();
  render();
}

function declineBooking(id) {
  if (!state.requests.some((request) => request.id === id)) return;
  state.requests = state.requests.filter((request) => request.id !== id);
  state.dayMissed++;
  notify('Booking dilewati. Rating tidak berkurang.');
  saveState();
  render();
}

function startCare(car, action, automatic = false) {
  if (!car || !Object.hasOwn(CARE, action) || car.status !== 'idle' || car[CARE[action].stat] >= 100) return false;
  const cost = maintenanceCost(action);
  if (!spend(cost, `${CARE[action].label} · ${car.plate}`, 'care')) return false;
  car.status = 'care';
  car.duration = maintenanceDuration(action);
  car.timer = car.duration;
  car.care = { action, automatic };
  return true;
}

function maintainCar(id, action) {
  const car = state.cars.find((item) => item.id === id);
  if (!car || !Object.hasOwn(CARE, action)) return;
  if (car.status !== 'idle') return notify('Mobil masih dipakai. Tunggu sampai selesai.');
  if (car[CARE[action].stat] >= 100) return notify('Bagian ini sudah prima, belum perlu dirawat.');
  if (!startCare(car, action)) return notify('Kas belum cukup untuk perawatan ini.');
  notify(`${CARE[action].working}. Selesai dalam ${Math.ceil(car.duration)} detik.`);
  saveState();
  render();
}

// Each worker handles one car at a time. Fuel always stays a manual tap action.
function runWorkers() {
  let changed = false;
  for (const [worker, action] of [['cleaner', 'wash'], ['mechanic', 'service']]) {
    if (!state.upgrades[worker]) continue;
    if (state.cars.some((car) => car.status === 'care' && car.care.action === action)) continue;
    const car = state.cars.find((item) => item.status === 'idle' && item[CARE[action].stat] < CARE[action].threshold);
    if (car && startCare(car, action, true)) changed = true;
  }
  return changed;
}

function buyUpgrade(kind) {
  if (kind.startsWith('car:')) {
    const type = kind.slice(4);
    if (!Object.hasOwn(CAR_TYPES, type)) return;
    if (state.cars.length >= MAX_CARS) return notify('Garasi penuh. Kapasitas maksimal 8 mobil.');
    const item = CAR_TYPES[type];
    if (state.cash < item.price + CASH_RESERVE) return notify('Kas belum cukup. Sisakan Rp200.000 untuk perawatan.');
    spend(item.price, `Beli ${item.label}`, 'upgrade');
    state.cars.push(createCar(type, state.nextCarId++));
    state.spawnIn = Math.min(state.spawnIn, 3);
    notify(`${item.label} masuk garasi. Armada baru siap jalan.`);
  } else {
    if (!Object.hasOwn(TEAM, kind)) return;
    const level = state.upgrades[kind];
    if (level >= MAX_UPGRADE) return notify('Upgrade ini sudah mencapai level maksimal.');
    const cost = TEAM[kind].price * (level + 1);
    if (state.cash < cost + CASH_RESERVE) return notify('Kas belum cukup. Sisakan Rp200.000 untuk perawatan.');
    spend(cost, `${TEAM[kind].label} level ${level + 1}`, 'upgrade');
    state.upgrades[kind]++;
    if (kind === 'ads') state.spawnIn = Math.min(state.spawnIn, 3);
    runWorkers();
    notify(`${TEAM[kind].label} level ${level + 1} aktif.`);
  }
  saveState();
  render();
}

function spawnBooking() {
  if (state.requests.length >= MAX_REQUESTS) return false;
  // Only ask for classes the player owns. A larger car may also cover a smaller booking.
  const owned = Object.keys(CAR_TYPES).filter((type) => state.cars.some((car) => car.type === type));
  const type = pick(owned);
  const hours = pick([4, 6, 8]);
  const patience = randomBetween(38, 48);
  state.requests.push({
    id: state.nextBookingId++, type, hours, name: pick(CUSTOMERS), trip: pick(TRIPS),
    payout: Math.round(CAR_TYPES[type].rate * (hours / 4) * randomBetween(1, 1.2) / 5000) * 5000,
    patience, maxPatience: patience
  });
  return true;
}

function finishRental(car) {
  const rental = car.rental;
  const previousRating = state.rating;
  state.cash += rental.payout;
  state.dayRevenue += rental.payout;
  state.totalRevenue += rental.payout;
  state.dayTrips++;
  state.totalTrips++;
  state.rating = Math.round(clamp(state.rating + (rental.prime ? 0.04 : -0.03), 1, 5) * 100) / 100;
  arrivals.set(car.id, { started: performance.now(), duration: 1050 });
  logTransaction(rental.payout, `Sewa · ${rental.name}`, 'rental');
  car.clean = Math.max(0, car.clean - randomBetween(38, 48));
  car.fuel = Math.max(0, car.fuel - randomBetween(26, 42));
  car.condition = Math.max(0, car.condition - randomBetween(10, 18));
  car.status = 'idle';
  car.timer = 0;
  car.duration = 0;
  car.rental = null;
  notify(`${car.plate} kembali. ${money(rental.payout)} masuk, waktunya cek mobil.`);
  const ratingChange = state.rating > previousRating ? 'Rating naik' : state.rating < previousRating ? 'Rating turun' : 'Rating tetap';
  showSceneFeedback(`${signedMoney(rental.payout)} masuk · ${ratingChange} ${state.rating.toFixed(2).replace('.', ',')}`);
  if (needsCare(car)) setTimeout(() => showSceneFeedback(`${modelName(car)} kembali kotor atau perlu servis`), 1700);
}

function finishCare(car) {
  const care = car.care;
  car[CARE[care.action].stat] = 100;
  car.status = 'idle';
  car.timer = 0;
  car.duration = 0;
  car.care = null;
  if (!care.automatic) notify(`${CARE[care.action].label} selesai. ${isReady(car) ? 'Mobil siap disewa lagi.' : 'Masih ada bagian yang perlu dirawat.'}`);
}

function finishDay() {
  if (state.pendingSummary) return;
  state.elapsed = DAY_SECONDS;
  const bonus = state.dayRevenue >= dayGoal() ? DAILY_BONUS : 0;
  if (bonus) {
    state.cash += bonus;
    state.dayBonus += bonus;
    logTransaction(bonus, 'Bonus target harian', 'bonus');
  }
  state.pendingSummary = {
    day: state.day, revenue: state.dayRevenue, expenses: state.dayExpenses,
    bonus, trips: state.dayTrips, missed: state.dayMissed, rating: state.rating, goal: dayGoal()
  };
  saveState();
  render();
  openDialog('day');
}

function startNextDay() {
  if (!state.pendingSummary) return;
  state.day++;
  state.elapsed = 0;
  state.dayRevenue = 0;
  state.dayExpenses = 0;
  state.dayBonus = 0;
  state.dayTrips = 0;
  state.dayMissed = 0;
  state.pendingSummary = null;
  state.spawnIn = Math.min(state.spawnIn, 5);
  closeDialog();
  saveState();
  render();
  notify(`Hari ${state.day} dimulai. Sewa dan perawatan kemarin tetap dilanjutkan.`);
}

function tick(dt) {
  if (state.pendingSummary || dt <= 0) return;
  const step = Math.min(dt, DAY_SECONDS - state.elapsed);
  state.elapsed += step;
  let changed = false;
  for (const request of state.requests) request.patience -= step;
  const expired = state.requests.filter((request) => request.patience <= 0);
  if (expired.length) {
    state.requests = state.requests.filter((request) => request.patience > 0);
    state.dayMissed += expired.length;
    state.rating = Math.round(clamp(state.rating - expired.length * 0.05, 1, 5) * 100) / 100;
    notify(`${expired.length} booking kedaluwarsa. Rating turun, layani antrean berikutnya.`);
    showSceneFeedback(`${expired.length} booking habis · Rating ${state.rating.toFixed(2).replace('.', ',')}`);
    if (state.requests.some((request) => request.id === selectedRequestId)) {
      selectedRequestId = null;
      highlightedCarId = null;
    }
    lastUrgentRequest = null;
    changed = true;
  }
  for (const car of state.cars) {
    if (car.status === 'idle') continue;
    car.timer = Math.max(0, car.timer - step);
    if (car.timer === 0) {
      if (car.status === 'rented') finishRental(car);
      else finishCare(car);
      changed = true;
    }
  }
  if (runWorkers()) changed = true;
  const urgent = state.requests.find((request) => request.patience <= 10);
  if (urgent && lastUrgentRequest !== urgent.id) {
    lastUrgentRequest = urgent.id;
    showSceneFeedback(`Booking ${String(urgent.id).padStart(3, '0')} hampir kedaluwarsa`);
  } else if (!urgent) {
    lastUrgentRequest = null;
  }
  state.spawnIn = Math.max(0, state.spawnIn - step);
  if (state.spawnIn === 0) {
    if (spawnBooking()) changed = true;
    state.spawnIn = Math.max(6, 14 - state.upgrades.ads * 2.5) + randomBetween(0, 2);
  }
  if (state.elapsed >= DAY_SECONDS) {
    finishDay();
    return;
  }
  if (changed) {
    saveState();
    render();
  }
  updateLiveUI();
}

function setMarkup(id, markup) {
  if (markupCache.get(id) === markup) return;
  $(id).innerHTML = markup;
  markupCache.set(id, markup);
}

function carArt(type, id = 0) {
  return `<canvas class="car-art" width="220" height="120" data-preview-type="${type}" data-preview-id="${id}" aria-hidden="true"></canvas>`;
}

function drawCarPreviews() {
  document.querySelectorAll('canvas[data-preview-type]').forEach((canvas) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save(); ctx.translate(canvas.width / 2, canvas.height * .39); ctx.scale(.42, .42);
    const type = canvas.dataset.previewType;
    const id = Number(canvas.dataset.previewId) || 1;
    const car = state.cars.find((item) => item.id === id && item.type === type) || createCar(type, id);
    drawCarSprite(ctx, car, 0, 0);
    ctx.restore();
  });
}

function fleetStatus(car) {
  if (car.status === 'rented') return { label: 'Sedang disewa', tone: 'rented' };
  if (car.status === 'care') return { label: CARE[car.care.action].working, tone: 'care' };
  if (needsCare(car)) return { label: 'Perlu dirawat', tone: 'returned' };
  return { label: 'Siap jalan', tone: 'ready' };
}

function renderOverview() {
  const cash = money(state.cash);
  $('cash').textContent = cash.length > 16 ? shortMoney(state.cash) : cash;
  $('cash').title = cash;
  $('cash').classList.toggle('compact', cash.length > 13);
  $('rating').textContent = state.rating.toFixed(1).replace('.', ',');
  $('day-label').textContent = `Hari ${state.day}`;
  $('day-revenue').textContent = shortMoney(state.dayRevenue);
  $('day-goal').textContent = shortMoney(dayGoal());
  const percent = Math.min(100, state.dayRevenue / dayGoal() * 100);
  $('goal-fill').style.transform = `scaleX(${percent / 100})`;
  $('goal-progress').setAttribute('aria-valuenow', String(Math.round(percent)));
  $('goal-progress').setAttribute('aria-valuetext', `${money(state.dayRevenue)} dari target ${money(dayGoal())}`);
  $('trip-count').textContent = `${state.dayTrips} perjalanan selesai`;
  $('first-tip').hidden = state.tutorialDone;
  $('queue-count').textContent = state.requests.length;
  $('fleet-count').textContent = state.cars.length;
  $('footer-day').textContent = `RODA / ${String(state.day).padStart(2, '0')}`;
  $('booking-badge').textContent = state.requests.length;
  $('booking-badge').hidden = state.requests.length === 0;
  const ready = state.cars.filter(isReady).length;
  const rented = state.cars.filter((car) => car.status === 'rented').length;
  const care = state.cars.filter((car) => car.status === 'idle' && needsCare(car)).length;
  $('care-count').textContent = care;
  $('fleet-badge').textContent = care;
  $('fleet-badge').hidden = care === 0;
  $('depot-status').textContent = `${ready} siap${rented ? ` · ${rented} disewa` : ' jalan'}${care ? ` · ${care} perlu dirawat` : ''}`;
  $('depot-capacity').textContent = `${state.cars.length} / ${MAX_CARS} mobil`;
  setMarkup('fleet-summary', `<span><i></i>${ready} siap jalan</span><span><i class="on-trip"></i>${rented} disewa</span><span><i class="care"></i>${state.cars.length - ready - rented} dirawat / menunggu</span>`);
  updateSaveStatus();
}

function updateSceneCounters() {
  $('zone-dirty-count').textContent = state.cars.filter((car) => car.status === 'idle' && car.clean < 65).length;
  $('zone-fuel-count').textContent = state.cars.filter((car) => car.status === 'idle' && car.fuel < 35).length;
  $('zone-service-count').textContent = state.cars.filter((car) => car.status === 'idle' && car.condition < 55).length;
  $('scene-hint').textContent = selectedRequestId
    ? (highlightedCarId ? 'TAP MOBIL YANG MENYALA UNTUK KIRIM' : 'BELUM ADA MOBIL COCOK, RAWAT ARMADA DULU')
    : $('car-inspector').hidden ? 'TAP PELANGGAN, MOBIL, ATAU ZONA KERJA' : $('scene-hint').textContent;
}

function renderRequests() {
  if (!state.requests.length) {
    setMarkup('requests', `<div class="empty-state">${icon('inbox')}<h3>Meja reservasi sedang lengang.</h3><p>Booking berikutnya segera masuk. Sambil menunggu, cek kondisi armada.</p><button class="text-button" type="button" data-action="tab" data-tab="fleet">Cek armada ${icon('arrow')}</button></div>`);
    return;
  }
  setMarkup('requests', state.requests.map((request) => {
    const car = findCar(request.type);
    const initials = request.name.split(' ').map((word) => word[0]).slice(0, 2).join('');
    const avatarColor = ['clay', 'sage', ''][request.id % 3];
    return `<article class="request-card ${selectedRequestId === request.id ? 'selected' : ''}" id="request-${request.id}">
      <div class="request-top"><span class="avatar ${avatarColor}" aria-hidden="true">${escapeHTML(initials)}</span><div class="customer-info"><h3>${escapeHTML(request.name)}</h3><span class="booking-ref">BK-${String(request.id).padStart(3, '0')}</span></div><button class="dismiss-button" type="button" data-action="decline" data-id="${request.id}" aria-label="Lewati booking ${escapeHTML(request.name)} tanpa penalti rating">${icon('close')}</button></div>
      <p class="trip-description">${escapeHTML(request.trip)}</p>
      <div class="booking-details"><div class="booking-tags"><span class="booking-tag">${icon('car')}${CAR_TYPES[request.type].label}</span><span class="booking-tag">${request.hours} jam</span></div><strong class="booking-price">${money(request.payout)}</strong></div>
      <div class="patience-row"><div class="patience-track" id="patience-${request.id}" role="progressbar" aria-label="Sisa waktu booking ${escapeHTML(request.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><div class="patience-fill" id="patience-fill-${request.id}"></div></div><span class="request-wait" id="wait-${request.id}"></span></div>
      <button class="primary-button" type="button" data-action="scene-select" data-id="${request.id}">${car ? `Pilih mobil di lot ${icon('arrow')}` : 'Pilih untuk cek kecocokan'}</button>
      ${car ? `<p class="matched-car">Cocok: ${escapeHTML(modelName(car))} · ${escapeHTML(car.plate)}</p>` : '<div class="unavailable-action"><button class="text-button" type="button" data-action="tab" data-tab="fleet">Rawat armada dulu <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button></div>'}
    </article>`;
  }).join(''));
}

function meter(label, value, threshold) {
  return `<div class="car-meter ${value < threshold ? 'low' : ''}" aria-label="${label} ${Math.round(value)} persen, minimal ${threshold} persen"><div class="car-meter-head"><span>${label}</span><strong>${Math.round(value)}%</strong></div><div class="car-meter-track"><span style="width:${value}%"></span></div></div>`;
}

function renderFleet() {
  const cars = fleetFilter === 'care' ? state.cars.filter((car) => car.status === 'idle' && needsCare(car)) : state.cars;
  if (!cars.length) {
    setMarkup('fleet', `<div class="empty-state">${icon('check')}<h3>Tidak ada perawatan tertunda.</h3><p>Mobilmu siap jalan, sedang disewa, atau sudah ditangani petugas.</p><button class="text-button" type="button" data-action="filter" data-filter="all">Lihat semua mobil ${icon('arrow')}</button></div>`);
    return;
  }
  setMarkup('fleet', cars.map((car) => {
    const status = fleetStatus(car);
    const type = CAR_TYPES[car.type];
    let actions;
    if (car.status === 'idle') {
      actions = `<div class="maintenance-actions">${Object.entries(CARE).map(([action, item]) => {
        const cost = maintenanceCost(action);
        const full = car[item.stat] >= 100;
        const affordable = state.cash >= cost;
        return `<button class="care-button ${car[item.stat] < item.threshold ? 'needed' : ''}" type="button" data-action="care" data-id="${car.id}" data-care="${action}" ${full || !affordable ? 'disabled' : ''} aria-label="${item.label} ${escapeHTML(car.plate)}, ${full ? 'sudah prima' : money(cost)}"><span>${icon(item.icon)}${item.label}</span><small>${full ? 'Sudah prima' : !affordable ? 'Kas kurang' : money(cost)}</small></button>`;
      }).join('')}</div>`;
    } else {
      const rented = car.status === 'rented';
      actions = `<div class="car-timer ${rented ? '' : 'care'}"><div class="car-timer-label"><span>${rented ? `Bersama ${escapeHTML(car.rental.name.split(' ')[0])}` : car.care.automatic ? 'Ditangani petugas' : 'Perawatan berjalan'}</span><strong id="car-time-${car.id}"></strong></div><div class="car-timer-track"><div class="car-timer-fill" id="car-progress-${car.id}"></div></div><p>${rented ? `${money(car.rental.payout)} masuk saat mobil kembali` : 'Mobil tersedia lagi setelah perawatan selesai'}</p></div>`;
    }
    const autoNote = car.status === 'idle' && needsCare(car) && ((car.clean < 65 && state.upgrades.cleaner) || (car.condition < 55 && state.upgrades.mechanic));
    return `<article class="fleet-card ${status.tone === 'returned' ? 'attention' : ''}" id="fleet-car-${car.id}"><div class="fleet-card-top"><div class="fleet-identity"><h3>${escapeHTML(modelName(car))} · ${escapeHTML(car.plate)}</h3><p>${type.label} · ${type.seats} kursi</p></div>${carArt(car.type, car.id)}</div><span class="status-pill ${status.tone}"><span class="status-dot"></span>${status.label}</span><div class="car-meters">${meter('Bersih', car.clean, 65)}${meter('BBM', car.fuel, 35)}${meter('Kondisi', car.condition, 55)}</div>${actions}${autoNote ? `<p class="auto-note">${icon('person')}Petugas akan menangani jika sedang luang dan kas cukup.</p>` : ''}</article>`;
  }).join(''));
  drawCarPreviews();
}

function renderShop() {
  $('upgrade-level').textContent = `Level ${businessLevel()}`;
  $('upgrade-capacity').textContent = `${state.cars.length} dari ${MAX_CARS} slot`;
  setMarkup('car-shop', Object.entries(CAR_TYPES).map(([key, type]) => {
    const full = state.cars.length >= MAX_CARS;
    const shortage = Math.max(0, type.price + CASH_RESERVE - state.cash);
    const owned = state.cars.filter((car) => car.type === key).length;
    return `<article class="shop-car"><div class="shop-car-display"><div><h3>${type.models.join(' / ')}</h3><p>${type.label} · ${type.seats} kursi · ${owned} dimiliki</p><p>Mulai ${shortMoney(type.rate)} / 4 jam</p></div>${carArt(key)}</div><div class="shop-car-footer"><div class="shop-price"><strong>${money(type.price)}</strong><small>${full ? 'Kapasitas penuh' : shortage ? `Kurang ${shortMoney(shortage)} termasuk cadangan` : 'Cadangan perawatan aman'}</small></div><button class="primary-button buy-button" type="button" data-action="buy" data-kind="car:${key}" ${full || shortage ? 'disabled' : ''} aria-label="Beli ${type.label}, ${money(type.price)}">${full ? 'Garasi penuh' : `${icon('plus')} Beli mobil`}</button></div></article>`;
  }).join(''));
  setMarkup('team-shop', Object.entries(TEAM).map(([key, item]) => {
    const level = state.upgrades[key];
    const maxed = level >= MAX_UPGRADE;
    const cost = item.price * (level + 1);
    const affordable = state.cash >= cost + CASH_RESERVE;
    return `<article class="team-upgrade"><span class="team-icon">${icon(item.icon)}</span><div class="team-description"><div class="team-title"><h3>${item.label}</h3><span class="team-level" aria-label="Level ${level} dari ${MAX_UPGRADE}">${[1, 2, 3].map((step) => `<i class="${level >= step ? 'filled' : ''}"></i>`).join('')}</span></div><p>${item.description}</p><div class="team-buy-row"><strong>${maxed ? 'Level 3' : money(cost)}</strong>${maxed ? `<span class="maxed-label">Maksimal ${icon('check')}</span>` : `<button class="primary-button buy-button" type="button" data-action="buy" data-kind="${key}" ${affordable ? '' : 'disabled'} aria-label="${level ? 'Naikkan level' : 'Beli'} ${item.label}, ${money(cost)}">${level ? 'Naikkan level' : key === 'ads' ? 'Pasang iklan' : 'Rekrut'}</button>`}</div></div></article>`;
  }).join(''));
  drawCarPreviews();
}

function renderLedger() {
  const income = state.dayRevenue + state.dayBonus;
  const net = income - state.dayExpenses;
  $('cash-in').textContent = money(income);
  $('cash-out').textContent = money(state.dayExpenses);
  $('cash-net').textContent = signedMoney(net);
  $('cash-net').classList.toggle('negative', net < 0);
  setMarkup('ledger', state.ledger.slice(0, 6).map((entry) => `<li class="ledger-entry"><span class="ledger-symbol ${entry.amount < 0 ? 'out' : ''}">${icon(entry.amount < 0 ? 'arrow' : 'receipt')}</span><div class="ledger-info"><strong>${escapeHTML(entry.label)}</strong><small>Hari ${entry.day} · ${escapeHTML(entry.time)}</small></div><span class="ledger-amount ${entry.amount < 0 ? 'out' : ''}">${signedMoney(entry.amount)}</span></li>`).join(''));
}

function render() {
  // Never replace a button between a finger touching down and the resulting click.
  if (pointerHeld) {
    renderPending = true;
    return;
  }
  renderPending = false;
  renderOverview();
  renderRequests();
  renderFleet();
  renderShop();
  renderLedger();
  updateLiveUI();
  updateSceneCounters();
  refreshScenePanel();
  drawSceneNow();
}

function refreshScenePanel() {
  const carPanel = $('car-inspector');
  if (!carPanel.hidden) {
    const car = state.cars.find((item) => item.id === highlightedCarId);
    if (car) carPanel.innerHTML = carInspectorMarkup(car);
    else carPanel.hidden = true;
  }
  const zonePanel = $('zone-panel');
  if (!zonePanel.hidden && CARE[zonePanel.dataset.zone]) renderZonePanel(zonePanel.dataset.zone);
}

// Countdown updates do not rebuild cards, so scrolling, focus, and tapping stay stable.
function updateLiveUI() {
  $('game-clock').textContent = clockText();
  $('shift-fill').style.width = `${state.elapsed / DAY_SECONDS * 100}%`;
  $('shift-label').textContent = dialog.open || document.hidden ? 'Dijeda' : 'Rental buka';
  $('next-arrival').textContent = state.requests.length >= MAX_REQUESTS ? 'Antrean penuh' : `Baru dalam ${Math.ceil(state.spawnIn)} dtk`;
  for (const request of state.requests) {
    const wait = $(`wait-${request.id}`);
    if (!wait) continue;
    const percent = clamp(request.patience / request.maxPatience * 100, 0, 100);
    wait.textContent = `Sisa ${Math.ceil(request.patience)} dtk`;
    $(`patience-fill-${request.id}`).style.width = `${percent}%`;
    $(`patience-${request.id}`).setAttribute('aria-valuenow', String(Math.round(percent)));
    $(`request-${request.id}`).classList.toggle('urgent', request.patience <= 10);
  }
  for (const car of state.cars) {
    const timer = $(`car-time-${car.id}`);
    if (car.status === 'idle' || !timer) continue;
    timer.textContent = `${Math.ceil(car.timer)} dtk lagi`;
    $(`car-progress-${car.id}`).style.width = `${clamp((1 - car.timer / car.duration) * 100, 0, 100)}%`;
  }
}

function switchTab(tab, shouldScroll = true) {
  if (!['booking', 'fleet', 'upgrade'].includes(tab)) return;
  const changed = activeTab !== tab;
  activeTab = tab;
  for (const name of ['booking', 'fleet', 'upgrade']) {
    $(`panel-${name}`).hidden = name !== tab;
    $(`tab-${name}`).classList.toggle('active', name === tab);
    $(`tab-${name}`).setAttribute('aria-selected', String(name === tab));
    $(`tab-${name}`).tabIndex = name === tab ? 0 : -1;
  }
  render();
  if (changed && shouldScroll) window.scrollTo({ top: 0, behavior: 'instant' });
}

function setFleetFilter(filter) {
  if (!['all', 'care'].includes(filter)) return;
  fleetFilter = filter;
  document.querySelectorAll('.filter-button').forEach((button) => {
    button.classList.toggle('active', button.dataset.filter === filter);
    button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  });
  render();
}

function focusCar(id) {
  setFleetFilter('all');
  switchTab('fleet', false);
  const card = $(`fleet-car-${id}`);
  if (!card) return;
  card.classList.remove('highlight');
  requestAnimationFrame(() => {
    card.classList.add('highlight');
    card.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
}

function summaryContent() {
  const summary = state.pendingSummary;
  if (!summary) return '';
  const achieved = summary.revenue >= summary.goal;
  return `<p class="dialog-kicker">Tutup buku / Hari ${summary.day}</p><h2 class="dialog-title" id="dialog-title">${achieved ? 'Kerja bagus hari ini.' : 'Besok, coba lagi.'}</h2><p class="dialog-description">${summary.trips} perjalanan selesai. ${summary.missed} booking terlewat. Armada dan antrean tetap aman selama rekap ini terbuka.</p><div class="daily-result"><div class="result-row"><span>Omzet sewa</span><strong>${money(summary.revenue)}</strong></div><div class="result-row"><span>Target hari ini</span><strong>${money(summary.goal)}</strong></div><div class="result-row"><span>Perawatan &amp; upgrade</span><strong>${money(summary.expenses)}</strong></div><div class="result-row"><span>Rating pelanggan</span><strong>${summary.rating.toFixed(2).replace('.', ',')} / 5</strong></div><div class="result-row total"><span>Selisih, termasuk bonus</span><strong>${signedMoney(summary.revenue + summary.bonus - summary.expenses)}</strong></div></div>${achieved ? `<div class="bonus-note">${icon('check')}<span>Target tercapai. Bonus <strong>${money(summary.bonus)}</strong> sudah masuk ke kas.</span></div>` : `<p class="save-notice">${icon('info')}Raih target omzet besok untuk bonus ${money(DAILY_BONUS)}. Tidak ada denda jika target belum tercapai.</p>`}<div class="dialog-buttons"><button class="primary-button" type="button" data-action="next-day">Buka hari ${state.day + 1} ${icon('arrow')}</button></div>`;
}

function openDialog(kind) {
  if (state.pendingSummary) kind = 'day';
  const closeButton = `<button class="dismiss-button dialog-close" type="button" data-action="close-dialog" aria-label="Tutup dan lanjut main">${icon('close')}</button>`;
  let content;
  if (kind === 'day') {
    content = summaryContent();
  } else if (kind === 'pause') {
    content = `<p class="dialog-kicker">Permainan dijeda</p><h2 class="dialog-title" id="dialog-title">Tarik napas dulu.</h2><p class="dialog-description">Jam, antrean pelanggan, dan perjalanan mobil berhenti sementara. Rentalmu menunggu saat kamu siap lagi.</p><div class="dialog-buttons"><button class="primary-button" type="button" data-action="close-dialog">${icon('play')} Lanjut main</button><button class="primary-button secondary" type="button" data-action="help">Lihat cara main</button></div>`;
  } else if (kind === 'help') {
    content = `${closeButton}<p class="dialog-kicker">Cukup pakai jempol</p><h2 class="dialog-title" id="dialog-title">Satu tap, mulai jalan.</h2><ol class="help-steps"><li><strong>Pilih pelanggan di lot</strong><p>Tap orang yang menunggu. Mobil yang cocok akan menyala. Tap mobil itu untuk berangkat. Kelas lebih tinggi bisa memenuhi booking yang lebih kecil.</p></li><li><strong>Rawat di zona kerja</strong><p>Tap area cuci, pompa BBM, atau bengkel di lot. Pilih mobil yang ingin ditangani. Bersih minimal 65%, BBM 35%, dan kondisi 55% agar siap jalan.</p></li><li><strong>Jaga ulasan pelanggan</strong><p>Berangkat dengan bersih minimal 85%, BBM 60%, dan kondisi 75% menaikkan rating 0,04. Di bawah itu, rating turun 0,03. Booking kedaluwarsa mengurangi rating 0,05; tombol silang melewati booking tanpa penalti.</p></li><li><strong>Kembangkan rental</strong><p>Beli Brio, Calya, Sigra, Avanza, Innova, Fortuner, Pajero, atau mobil mewah BMW. Rekrut petugas cuci dan mekanik agar mereka bisa merawat armada otomatis. Isi BBM selalu manual.</p></li><li><strong>Tutup buku setiap hari</strong><p>Satu hari buka, pukul 08.00 sampai 20.00, berlangsung 120 detik. Runtaskan target omzet untuk bonus Rp125.000. Menu, tab browser yang tidak aktif, dan rekap harian menjeda game.</p></li></ol><div class="dialog-buttons"><button class="primary-button" type="button" data-action="close-dialog">Siap, lanjut main ${icon('arrow')}</button></div>`;
  } else if (kind === 'reset') {
    content = `<p class="dialog-kicker">Mulai dari awal</p><h2 class="dialog-title" id="dialog-title">Buka garasi baru?</h2><p class="dialog-description">Kas, mobil, rating, dan upgrade di simpanan Roda akan dihapus. Kamu kembali ke hari 1 dengan dua mobil dan modal Rp1.250.000. Tindakan ini tidak bisa dibatalkan.</p><div class="dialog-buttons"><button class="primary-button secondary" type="button" data-action="menu">Batal, pertahankan garasi</button><button class="primary-button danger" type="button" data-action="confirm-reset">${icon('restart')} Ya, mulai ulang</button></div>`;
  } else {
    kind = 'menu';
    content = `${closeButton}<p class="dialog-kicker">Buku pemilik</p><h2 class="dialog-title" id="dialog-title">Garasi kecil.<br>Rencana besar.</h2><div class="menu-stats"><div><span>Total perjalanan</span><strong>${numberFormat.format(state.totalTrips)}</strong></div><div><span>Level bisnis</span><strong>${businessLevel()}</strong></div></div><p class="save-notice">${icon(storageAvailable ? 'check' : 'info')}<span>${storageAvailable ? 'Progres tersimpan otomatis di browser ini. Buka kembali dari alamat yang sama untuk melanjutkan. Tidak ada simulasi saat game ditutup.' : 'Browser tidak mengizinkan penyimpanan. Game tetap bisa dimainkan, tetapi progres hilang saat halaman ditutup. Izinkan penyimpanan situs untuk menyimpan progres.'}</span></p><div class="dialog-buttons"><button class="primary-button" type="button" data-action="help">${icon('info')} Cara main</button><button class="primary-button secondary" type="button" data-action="close-dialog">Lanjut kelola rental ${icon('arrow')}</button></div><button class="text-danger" type="button" data-action="reset">Mulai ulang permainan</button>`;
  }
  if (!dialog.open) lastFocusedElement = document.activeElement;
  $('dialog-content').innerHTML = content;
  dialog.dataset.kind = kind;
  if (!dialog.open) dialog.showModal();
  document.body.classList.add('dialog-open');
  saveState();
  updateLiveUI();
}

function closeDialog() {
  if (state.pendingSummary) return;
  dialog.close();
  document.body.classList.remove('dialog-open');
  lastTick = performance.now();
  if (lastFocusedElement?.isConnected) lastFocusedElement.focus({ preventScroll: true });
  updateLiveUI();
  drawSceneNow();
}

function resetGame() {
  state = createState();
  fleetFilter = 'all';
  markupCache.clear();
  closeDialog();
  switchTab('booking');
  setFleetFilter('all');
  saveState();
  render();
  notify('Garasi baru dibuka. Dua booking pertama sudah menunggu.');
}

function handleAction(event) {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  if (action === 'tab') switchTab(button.dataset.tab);
  else if (action === 'accept') acceptBooking(Number(button.dataset.id));
  else if (action === 'scene-select') {
    const request = state.requests.find((item) => item.id === Number(button.dataset.id));
    selectCustomer(request);
    lotCanvas.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  else if (action === 'decline') declineBooking(Number(button.dataset.id));
  else if (action === 'care') maintainCar(Number(button.dataset.id), button.dataset.care);
  else if (action === 'zone') {
    renderZonePanel(button.dataset.zone);
    $('zone-panel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  else if (action === 'close-scene') {
    selectedRequestId = null;
    highlightedCarId = null;
    closeScenePanels();
    $('scene-hint').textContent = 'TAP PELANGGAN, MOBIL, ATAU ZONA KERJA';
    drawSceneNow();
  }
  else if (action === 'buy') buyUpgrade(button.dataset.kind);
  else if (action === 'filter') setFleetFilter(button.dataset.filter);
  else if (action === 'focus-car') focusCar(Number(button.dataset.id));
  else if (['pause', 'menu', 'help', 'reset'].includes(action)) openDialog(action);
  else if (action === 'close-dialog') closeDialog();
  else if (action === 'next-day') startNextDay();
  else if (action === 'confirm-reset') resetGame();
}

document.addEventListener('click', handleAction);
lotCanvas.addEventListener('click', scenePointer);
lotCanvas.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  if (selectedRequestId && highlightedCarId) acceptBooking(selectedRequestId, highlightedCarId);
  else if (state.requests.length) selectCustomer(state.requests[0]);
  else if (highlightedCarId) inspectCar(state.cars.find((car) => car.id === highlightedCarId));
});
document.addEventListener('pointerdown', () => { pointerHeld = true; }, { passive: true });
function releasePointer() {
  pointerHeld = false;
  setTimeout(() => { if (renderPending) render(); }, 0);
}
document.addEventListener('pointerup', releasePointer, { passive: true });
document.addEventListener('pointercancel', releasePointer, { passive: true });
window.addEventListener('blur', () => { pointerHeld = false; });
document.addEventListener('visibilitychange', () => {
  pointerHeld = false;
  lastTick = performance.now();
  saveState();
  if (!document.hidden && renderPending) render();
  updateLiveUI();
  if (!document.hidden) drawSceneNow();
});
window.addEventListener('pagehide', saveState);
dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeDialog();
});
dialog.addEventListener('close', () => {
  document.body.classList.remove('dialog-open');
  lastTick = performance.now();
  updateLiveUI();
});
// Native tab semantics with optional arrow navigation for assistive technology.
document.querySelector('.bottom-nav').addEventListener('keydown', (event) => {
  const tabs = ['booking', 'fleet', 'upgrade'];
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  let index = tabs.indexOf(activeTab);
  if (event.key === 'Home') index = 0;
  else if (event.key === 'End') index = tabs.length - 1;
  else index = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  switchTab(tabs[index]);
  $(`tab-${tabs[index]}`).focus({ preventScroll: true });
});

render();
saveState();
if (state.pendingSummary) openDialog('day');
else if (discardedSave) notify('Simpanan tidak cocok atau rusak. Garasi baru sudah disiapkan.');
else if (!storageAvailable) notify('Penyimpanan browser tidak tersedia. Progres hanya berlaku selama halaman ini terbuka.');

setInterval(() => {
  const now = performance.now();
  const elapsed = Math.min(1, Math.max(0, (now - lastTick) / 1000));
  lastTick = now;
  if (document.hidden || dialog.open || state.pendingSummary) return;
  tick(elapsed);
  autosaveElapsed += elapsed;
  if (autosaveElapsed >= 4) {
    autosaveElapsed = 0;
    saveState();
  }
}, 250);
