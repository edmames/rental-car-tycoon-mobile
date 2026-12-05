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
let lotScene = null;
let sceneAvailable = false;
let selectedRequestId = null;
let highlightedCarId = null;
let sceneFeedbackTimeout;
let lastUrgentRequest = null;
const shopModels = { city: 'Brio', mpv: 'Avanza', suv: 'Fortuner' };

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
      { id: 2, name: CUSTOMERS[1], type: 'mpv', hours: 6, payout: 410000, trip: 'Antar anak ke sekolah dan les', patience: 55, maxPatience: 55 }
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
    if (request.persona !== undefined && !['mudik', 'school', 'business', 'tourist', 'wedding', 'vip', 'scammer'].includes(request.persona)) return false;
    if (request.verification !== undefined && !['pending', 'verified', 'rejected'].includes(request.verification)) return false;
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
  delete $('zone-panel').dataset.zone;
}

function drawSceneNow() {
  lotScene?.invalidate();
}

function initializeScene() {
  const failed = (message) => {
    sceneAvailable = false;
    $('scene-error').hidden = false;
    $('scene-error-copy').textContent = message;
    $('lot-labels').hidden = true;
    $('scene-mode').textContent = 'MODE PANEL';
    markupCache.delete('requests');
    renderRequests();
  };
  if (!globalThis.RodaScene3D) return failed('Mesin 3D tidak termuat. Panel bisnis tetap bisa dipakai.');
  lotScene = globalThis.RodaScene3D.create({
    canvas: lotCanvas, overlay: $('lot-labels'), getState: () => state,
    getSelection: () => ({ carId: highlightedCarId, requestId: selectedRequestId }),
    getZone: () => $('zone-panel').hidden ? null : $('zone-panel').dataset.zone,
    isPaused: () => dialog.open || document.hidden || Boolean(state.pendingSummary),
    onPick: handleScenePick, onError: failed,
    onReady: () => {
      sceneAvailable = true;
      $('scene-error').hidden = true;
      $('lot-labels').hidden = false;
      $('scene-mode').textContent = '3D / KAMERA TETAP';
      markupCache.delete('requests');
      renderRequests();
    }
  });
}

function selectCustomer(request) {
  if (!request) return;
  selectedRequestId = request.id;
  highlightedCarId = bookingCleared(request) ? findCar(request.type)?.id ?? null : null;
  $('scene-hint').textContent = highlightedCarId ? 'TAP MOBIL YANG MENYALA UNTUK KIRIM' : 'BELUM ADA MOBIL COCOK, RAWAT ARMADA DULU';
  closeScenePanels();
  showSceneFeedback(highlightedCarId ? `Booking ${String(request.id).padStart(3, '0')} · ${modelName(state.cars.find((car) => car.id === highlightedCarId))} cocok` : 'Belum ada mobil siap yang cocok');
  drawSceneNow();
  renderRequests();
  renderSelectedBooking();
  updateSceneCounters();
}

function inspectCar(car) {
  if (!car) return;
  highlightedCarId = car.id;
  selectedRequestId = null;
  $('scene-hint').textContent = car.status === 'rented' ? 'MOBIL KEMBALI OTOMATIS SAAT WAKTU HABIS' : car.status === 'care' ? 'STAFF SEDANG MENANGANI MOBIL INI' : 'PILIH ZONA ATAU RAWAT MOBIL INI';
  $('zone-panel').hidden = true;
  $('car-inspector').innerHTML = carInspectorMarkup(car);
  $('car-inspector').hidden = false;
  renderSelectedBooking();
  drawSceneNow();
}

function renderZonePanel(zoneName) {
  const item = CARE[zoneName];
  if (!item) return;
  selectedRequestId = null;
  renderSelectedBooking();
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
  if (!sceneAvailable) return;
  handleScenePick(lotScene.pick(event.clientX, event.clientY));
}

function handleScenePick(target) {
  if (dialog.open || state.pendingSummary) return;
  const customer = target?.kind === 'customer' ? state.requests.find((request) => request.id === target.id) : null;
  if (customer) return selectCustomer(customer);
  const car = target?.kind === 'car' ? state.cars.find((item) => item.id === target.id) : null;
  if (car) {
    if (selectedRequestId) {
      const request = state.requests.find((item) => item.id === selectedRequestId);
      if (request && !bookingCleared(request)) return notify('Cek dokumen booking dulu sebelum mengirim mobil.');
      if (!isReady(car)) return notify('Mobil belum siap. Cek kebersihan, BBM, dan kondisinya.');
      if (request && CAR_TYPES[car.type].rank >= CAR_TYPES[request.type].rank) {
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
  if (target?.kind === 'staff') {
    switchTab('office');
    return;
  }
  const zone = target?.kind === 'zone' && Object.hasOwn(CARE, target.id) ? target.id : null;
  if (zone) {
    renderZonePanel(zone);
    if (zone === 'wash' && state.upgrades.cleaner) showSceneFeedback('Petugas cuci siap bekerja');
    else if (zone === 'service' && state.upgrades.mechanic) showSceneFeedback('Mekanik siaga di bengkel');
    else showSceneFeedback(`${CARE[zone].label}: pilih mobil yang akan ditangani`);
  } else if (selectedRequestId) {
    selectedRequestId = null;
    highlightedCarId = null;
    $('scene-hint').textContent = 'TAP PELANGGAN, LALU MOBIL COCOK';
    renderRequests();
    renderSelectedBooking();
    drawSceneNow();
  }
}

function bookingCleared(request) {
  return request.verification !== 'pending' && request.verification !== 'rejected';
}

function customerDesign(request) {
  return globalThis.RodaCharacters?.forRequest(request) || { id: 'mudik', label: 'Pelanggan', colors: { top: '#58735b' } };
}

function checkDocuments(id) {
  const request = state.requests.find((item) => item.id === id);
  if (!request || request.verification !== 'pending') return;
  request.verification = customerDesign(request).id === 'scammer' ? 'rejected' : 'verified';
  notify(request.verification === 'rejected' ? 'Nomor identitas tidak cocok dengan kontrak. Tolak booking ini tanpa penalti.' : 'KTP dan kontrak cocok. Booking siap dilayani.');
  if (selectedRequestId === id) highlightedCarId = bookingCleared(request) ? findCar(request.type)?.id ?? null : null;
  saveState();
  render();
}

function renderSelectedBooking() {
  const request = state.requests.find((item) => item.id === selectedRequestId);
  $('scene-booking').hidden = !request;
  if (!request) return;
  const car = findCar(request.type);
  const documentAction = request.verification === 'pending'
    ? `<button class="primary-button" type="button" data-action="verify" data-id="${request.id}">${icon('receipt')} Cek KTP & kontrak</button>`
    : request.verification === 'rejected'
      ? `<button class="primary-button danger" type="button" data-action="decline" data-id="${request.id}">Tolak dokumen tidak cocok</button>`
      : `<p>${car ? `Tap ${escapeHTML(modelName(car))} yang ditandai di lot.` : 'Belum ada mobil siap dari kelas yang sesuai.'}</p>${!sceneAvailable && car ? `<button class="primary-button" type="button" data-action="accept" data-id="${request.id}">Kirim ${escapeHTML(modelName(car))}</button>` : ''}`;
  setMarkup('scene-booking', `<div class="selected-booking-head"><span>${icon('person')}<strong>BK-${String(request.id).padStart(3, '0')} · ${escapeHTML(customerDesign(request).label)}</strong></span><b>${money(request.payout)}</b></div>${documentAction}`);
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
  if (!bookingCleared(request)) return notify('Dokumen belum lolos. Periksa booking sebelum mengirim mobil.');
  const preferred = preferredCarId === null ? null : state.cars.find((item) => item.id === preferredCarId);
  if (preferredCarId !== null && (!preferred || !isReady(preferred) || CAR_TYPES[preferred.type].rank < CAR_TYPES[request.type].rank)) return notify('Mobil pilihan belum siap atau kelasnya tidak sesuai.');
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
  if (selectedRequestId === id) { selectedRequestId = null; highlightedCarId = null; }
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

function buyUpgrade(kind, chosenModel = null) {
  if (kind.startsWith('car:')) {
    const type = kind.slice(4);
    if (!Object.hasOwn(CAR_TYPES, type)) return;
    if (state.cars.length >= MAX_CARS) return notify('Garasi penuh. Kapasitas maksimal 8 mobil.');
    const item = CAR_TYPES[type];
    if (chosenModel !== null && !item.models.includes(chosenModel)) return;
    if (state.cash < item.price + CASH_RESERVE) return notify('Kas belum cukup. Sisakan Rp200.000 untuk perawatan.');
    spend(item.price, `Beli ${item.label}`, 'upgrade');
    const car = createCar(type, state.nextCarId++);
    if (chosenModel) car.model = chosenModel;
    state.cars.push(car);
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
  const id = state.nextBookingId++;
  const persona = globalThis.RodaCharacters?.forRequest({ id }).id || 'mudik';
  const trip = { mudik: 'Mudik keluarga ke Cirebon', school: 'Antar anak ke sekolah dan les', business: 'Kunjungan kantor cabang Bandung', tourist: 'Wisata kota dan kuliner Bogor', wedding: 'Antar pengantin ke gedung acara', vip: 'Penjemputan tamu di bandara', scammer: 'Sewa luar kota, dokumen belum dicek' }[persona];
  state.requests.push({
    id, type, hours, name: pick(CUSTOMERS), trip, persona,
    verification: persona === 'scammer' || Math.random() < .2 ? 'pending' : 'verified',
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
    if (selectedRequestId && !state.requests.some((request) => request.id === selectedRequestId)) {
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

function carArt(type, id = 0, model = '') {
  return `<canvas class="car-art" width="240" height="132" data-preview-type="${type}" data-preview-id="${id}" data-preview-model="${model}" aria-hidden="true"></canvas>`;
}

function drawCarPreviews() {
  document.querySelectorAll('canvas[data-preview-type]').forEach((canvas) => {
    const type = canvas.dataset.previewType;
    const id = Number(canvas.dataset.previewId);
    const car = state.cars.find((item) => item.id === id && item.type === type) || { ...createCar(type, state.nextCarId), model: canvas.dataset.previewModel || CAR_TYPES[type].models[0] };
    const key = `${modelName(car)}/${car.id}/${Math.floor(car.clean / 10)}/${sceneAvailable}`;
    if (canvas.dataset.rendered === key) return;
    try {
      if (sceneAvailable && lotScene?.preview(car, canvas)) { canvas.dataset.rendered = key; return; }
    } catch { /* A failed thumbnail must never interrupt the business controls. */ }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = CAR_TYPES[type].color;
    ctx.fillRect(25, 55, 190, 27);
    ctx.beginPath(); ctx.moveTo(60, 55); ctx.lineTo(85, 28); ctx.lineTo(155, 28); ctx.lineTo(182, 55); ctx.fill();
    ctx.fillStyle = '#303f36';
    for (const x of [66, 177]) { ctx.beginPath(); ctx.arc(x, 82, 15, 0, Math.PI * 2); ctx.fill(); }
    canvas.dataset.rendered = key;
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
  const request = state.requests.find((item) => item.id === selectedRequestId);
  $('scene-hint').textContent = request && !bookingCleared(request) ? 'CEK KTP DAN KONTRAK SEBELUM KIRIM' : selectedRequestId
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
    const role = customerDesign(request);
    const cleared = bookingCleared(request);
    const documentButton = request.verification === 'pending'
      ? `<button class="document-button" type="button" data-action="verify" data-id="${request.id}">${icon('receipt')} Cek KTP & kontrak</button>`
      : request.verification === 'rejected' ? '<p class="document-warning">Dokumen tidak cocok. Lewati booking ini tanpa penalti.</p>' : '';
    return `<article class="request-card ${selectedRequestId === request.id ? 'selected' : ''}" id="request-${request.id}">
      <div class="request-top"><span class="avatar ${avatarColor}" aria-hidden="true">${escapeHTML(initials)}</span><div class="customer-info"><h3>${escapeHTML(request.name)}</h3><span class="booking-ref">BK-${String(request.id).padStart(3, '0')} · ${escapeHTML(role.label)}</span></div><button class="dismiss-button" type="button" data-action="decline" data-id="${request.id}" aria-label="Lewati booking ${escapeHTML(request.name)} tanpa penalti rating">${icon('close')}</button></div>
      <p class="trip-description">${escapeHTML(request.trip)}</p>
      <div class="booking-details"><div class="booking-tags"><span class="booking-tag">${icon('car')}${CAR_TYPES[request.type].label}</span><span class="booking-tag">${request.hours} jam</span></div><strong class="booking-price">${money(request.payout)}</strong></div>
      <div class="patience-row"><div class="patience-track" id="patience-${request.id}" role="progressbar" aria-label="Sisa waktu booking ${escapeHTML(request.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><div class="patience-fill" id="patience-fill-${request.id}"></div></div><span class="request-wait" id="wait-${request.id}"></span></div>
      ${documentButton}
      <button class="primary-button" type="button" data-action="${!sceneAvailable && car && cleared ? 'accept' : 'scene-select'}" data-id="${request.id}" ${request.verification === 'rejected' ? 'disabled' : ''}>${!cleared ? 'Lihat booking' : !sceneAvailable && car ? `Kirim ${escapeHTML(modelName(car))}` : car ? `Pilih mobil di lot ${icon('arrow')}` : 'Pilih untuk cek kecocokan'}</button>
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
    const selectedModel = shopModels[key];
    const design = globalThis.RodaVehicles?.models[selectedModel];
    return `<article class="shop-car"><div class="model-picker" role="group" aria-label="Pilih model ${type.label}">${type.models.map((model) => `<button type="button" data-action="shop-model" data-type="${key}" data-model="${model}" class="model-option ${selectedModel === model ? 'active' : ''}" aria-pressed="${selectedModel === model}">${model}</button>`).join('')}</div><div class="shop-car-display"><div><h3>${selectedModel}</h3><p>${type.label} · ${owned} dimiliki</p><p>Mulai ${shortMoney(type.rate)} / 4 jam</p>${design ? `<p class="model-dimensions">${design.length.toFixed(2).replace('.', ',')} × ${design.width.toFixed(2).replace('.', ',')} × ${design.height.toFixed(2).replace('.', ',')} m</p>` : ''}</div>${carArt(key, 0, selectedModel)}</div><div class="shop-car-footer"><div class="shop-price"><strong>${money(type.price)}</strong><small>${full ? 'Kapasitas penuh' : shortage ? `Kurang ${shortMoney(shortage)} termasuk cadangan` : 'Cadangan perawatan aman'}</small></div><button class="primary-button buy-button" type="button" data-action="buy" data-kind="car:${key}" data-model="${selectedModel}" ${full || shortage ? 'disabled' : ''} aria-label="Beli ${selectedModel}, ${money(type.price)}">${full ? 'Garasi penuh' : `${icon('plus')} Beli ${selectedModel}`}</button></div></article>`;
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

function businessSnapshot() {
  const rented = state.cars.filter((car) => car.status === 'rented');
  return {
    ready: state.cars.filter(isReady).length,
    occupied: rented.length,
    utilization: Math.round(rented.length / state.cars.length * 100),
    receivables: rented.reduce((sum, car) => sum + car.rental.payout, 0),
    net: state.dayRevenue + state.dayBonus - state.dayExpenses,
    averageFare: state.totalTrips ? Math.round(state.totalRevenue / state.totalTrips) : 0,
    careSpend: -state.ledger.filter((entry) => entry.day === state.day && entry.kind === 'care').reduce((sum, entry) => sum + entry.amount, 0),
    pendingDocuments: state.requests.filter((request) => request.verification === 'pending').length
  };
}

function renderOffice() {
  const snapshot = businessSnapshot();
  $('office-net').textContent = signedMoney(snapshot.net);
  $('office-receivables').textContent = money(snapshot.receivables);
  $('office-utilization').textContent = `${snapshot.utilization}%`;
  $('office-available').textContent = `${snapshot.ready} dari ${state.cars.length} mobil siap`;
  $('office-average').textContent = snapshot.averageFare ? money(snapshot.averageFare) : 'Belum ada perjalanan';
  $('office-reserve').textContent = money(Math.min(state.cash, CASH_RESERVE));
  $('office-care').textContent = money(snapshot.careSpend);
  const traveling = state.cars.filter((car) => car.status !== 'idle');
  setMarkup('office-timeline', traveling.length ? traveling.map((car) => `<button class="operation-row" type="button" data-action="focus-car" data-id="${car.id}"><span class="operation-symbol">${icon(car.status === 'rented' ? 'car' : CARE[car.care.action].icon)}</span><span><strong>${escapeHTML(modelName(car))} · ${escapeHTML(car.plate)}</strong><small>${car.status === 'rented' ? escapeHTML(car.rental.name) : CARE[car.care.action].working}</small></span><b id="office-time-${car.id}">${Math.ceil(car.timer)} dtk</b></button>`).join('') : '<p class="empty-state-copy">Belum ada mobil di perjalanan atau perawatan.</p>');
  setMarkup('office-staff', [['admin', 'Admin rental', null], ['cleaner', 'Petugas cuci', 'wash'], ['mechanic', 'Mekanik', 'service']].map(([role, label, care]) => {
    const active = care ? state.cars.filter((car) => car.status === 'care' && car.care.action === care).length : state.requests.length;
    const level = state.upgrades[role] || 0;
    const status = !care ? `${active} booking di meja` : active ? `${active} mobil ditangani` : level ? 'Siaga otomatis' : 'Panggilan manual';
    return `<div class="staff-row"><span class="staff-monogram" style="--uniform:${globalThis.RodaCharacters?.designs[role].colors.top || '#58735b'}">${icon('person')}</span><span><strong>${label}</strong><small>${status}</small></span><b>${care ? level ? `Lv. ${level}` : 'Lepas' : 'Tetap'}</b></div>`;
  }).join(''));
  const documents = state.requests.filter((request) => !bookingCleared(request));
  setMarkup('office-documents', documents.length ? documents.map((request) => `<div class="document-row"><span><strong>BK-${String(request.id).padStart(3, '0')} · ${escapeHTML(request.name)}</strong><small>${request.verification === 'rejected' ? 'Identitas tidak cocok' : 'Menunggu pemeriksaan KTP dan kontrak'}</small></span><button class="text-button" type="button" data-action="${request.verification === 'rejected' ? 'decline' : 'verify'}" data-id="${request.id}">${request.verification === 'rejected' ? 'Tolak' : 'Periksa'} ${icon('arrow')}</button></div>`).join('') : `<p class="document-clear">${icon('check')}Tidak ada dokumen tertunda.</p>`);
}

function render() {
  // Never replace a button between a finger touching down and the resulting click.
  if (pointerHeld) {
    renderPending = true;
    return;
  }
  renderPending = false;
  if (selectedRequestId) {
    const request = state.requests.find((item) => item.id === selectedRequestId);
    if (!request) { selectedRequestId = null; highlightedCarId = null; }
    else highlightedCarId = bookingCleared(request) ? findCar(request.type)?.id ?? null : null;
  }
  renderOverview();
  renderRequests();
  renderFleet();
  renderShop();
  renderLedger();
  renderOffice();
  renderSelectedBooking();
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
    const officeTimer = $(`office-time-${car.id}`);
    if (officeTimer && car.status !== 'idle') officeTimer.textContent = `${Math.ceil(car.timer)} dtk`;
    const timer = $(`car-time-${car.id}`);
    if (car.status === 'idle' || !timer) continue;
    timer.textContent = `${Math.ceil(car.timer)} dtk lagi`;
    $(`car-progress-${car.id}`).style.width = `${clamp((1 - car.timer / car.duration) * 100, 0, 100)}%`;
  }
}

function switchTab(tab, shouldScroll = true) {
  if (!['booking', 'fleet', 'upgrade', 'office'].includes(tab)) return;
  const changed = activeTab !== tab;
  activeTab = tab;
  for (const name of ['booking', 'fleet', 'upgrade', 'office']) {
    $(`panel-${name}`).hidden = name !== tab;
    $(`tab-${name}`).classList.toggle('active', name === tab);
    $(`tab-${name}`).setAttribute('aria-selected', String(name === tab));
    $(`tab-${name}`).tabIndex = name === tab ? 0 : -1;
  }
  render();
  if (changed && shouldScroll) $('panel-host').scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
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
  selectedRequestId = null;
  highlightedCarId = null;
  lastUrgentRequest = null;
  closeScenePanels();
  lotScene?.reset();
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
  else if (action === 'verify') checkDocuments(Number(button.dataset.id));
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
    renderSelectedBooking();
    renderRequests();
    drawSceneNow();
  }
  else if (action === 'buy') buyUpgrade(button.dataset.kind, button.dataset.model || null);
  else if (action === 'shop-model' && Object.hasOwn(CAR_TYPES, button.dataset.type) && CAR_TYPES[button.dataset.type].models.includes(button.dataset.model)) {
    shopModels[button.dataset.type] = button.dataset.model;
    renderShop();
  }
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
  drawSceneNow();
});
// Native tab semantics with optional arrow navigation for assistive technology.
document.querySelector('.bottom-nav').addEventListener('keydown', (event) => {
  const tabs = ['booking', 'fleet', 'upgrade', 'office'];
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  let index = tabs.indexOf(activeTab);
  if (event.key === 'Home') index = 0;
  else if (event.key === 'End') index = tabs.length - 1;
  else index = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  switchTab(tabs[index]);
  $(`tab-${tabs[index]}`).focus({ preventScroll: true });
});

initializeScene();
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
