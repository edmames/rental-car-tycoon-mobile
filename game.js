'use strict';

(() => {
  const E = globalThis.RodaEngine;
  const SAVE_KEY = 'roda-rental-save-v3', BACKUP_KEY = `${SAVE_KEY}-backup`;
  const $ = (id) => document.getElementById(id);
  const panel = $('context'), canvas = $('world'), dialog = $('pause-dialog');
  const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const money = (n) => `Rp${nf.format(Math.round(n))}`;
  const short = (n) => n >= 1000000 ? `Rp${(n / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} jt` : `Rp${nf.format(Math.round(n / 1000))} rb`;
  const hudMoney = (n) => { const [unit, suffix] = n >= 1e12 ? [1e12, 'T'] : n >= 1e9 ? [1e9, 'M'] : n >= 1e6 ? [1e6, 'jt'] : [1e3, 'rb']; return `Rp${(n / unit).toLocaleString('id-ID', { maximumFractionDigits: 2 })} ${suffix}`; };
  const safe = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  let storageOK = true, loadMessage = '', view = null, held = false, pendingRender = false, paused = false, graphicsLost = false, activeStep = null;
  let selectedModel = 0, last = performance.now(), saveElapsed = 0, announcementTimer, pendingImport = null, pendingDispatch = null, pendingBank = null, world = null, lastPurchase = -Infinity;
  let sounds = false, audio = null, panelMarkup = '', dockOpen = false;
  const modelNames = Object.keys(E.MODELS);
  const restore = (data) => E.validate(data) ? data : E.migrate(data);
  function load() {
    try {
      sounds = localStorage.getItem('roda-sound') === 'on';
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        try { const data = JSON.parse(raw), next = restore(data); if (next) { if (data.version !== E.VERSION) loadMessage = 'Bank aktif, progres tetap aman. Arus kas hari migrasi ditandai parsial; riwayat lama tidak dibuat ulang.'; return next; } } catch { /* Try the last known-good backup. */ }
        const backup = localStorage.getItem(BACKUP_KEY);
        if (backup) { try { const next = restore(JSON.parse(backup)); if (next) { loadMessage = 'Simpanan utama rusak. Cadangan dipulihkan.'; return next; } } catch { /* Keep both damaged files intact below. */ } }
        localStorage.setItem(`${SAVE_KEY}-invalid-${Date.now()}`, raw);
        loadMessage = 'Simpanan rusak disalin sebagai cadangan. Rental baru dibuka.';
      } else {
        const legacy = localStorage.getItem('roda-rental-save-v1');
        if (legacy) {
          try { const migrated = E.migrate(JSON.parse(legacy)); if (migrated) { loadMessage = 'Rental lama dipindahkan. Kas dan armada tetap aman.'; return migrated; } } catch { /* The original V1 key is never modified. */ }
        }
      }
    } catch { storageOK = false; loadMessage = 'Penyimpanan diblokir. Unduh simpanan lewat admin sebelum menutup game.'; }
    return E.createState();
  }
  const rental = E.create(load());
  const state = () => rental.state;
  function save() {
    try {
      const previous = localStorage.getItem(SAVE_KEY);
      if (previous) { try { if (restore(JSON.parse(previous))) localStorage.setItem(BACKUP_KEY, previous); } catch { /* Do not overwrite a good backup with invalid JSON. */ } }
      localStorage.setItem(SAVE_KEY, JSON.stringify(state())); storageOK = true;
    } catch { storageOK = false; }
  }
  function announce(message, duration = 3100) {
    clearTimeout(announcementTimer); $('announcement').textContent = message; $('announcement').classList.add('show');
    announcementTimer = setTimeout(() => $('announcement').classList.remove('show'), duration);
  }
  function chime(kind) {
    if (!sounds || document.hidden) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state !== 'running') { audio.resume().catch(() => {}); return; }
      const start = audio.currentTime;
      [kind === 'returned' ? 660 : 440, kind === 'returned' ? 880 : 554].forEach((frequency, i) => {
        const oscillator = audio.createOscillator(), gain = audio.createGain(); oscillator.type = 'sine'; oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0, start + i * .11); gain.gain.linearRampToValueAtTime(.045, start + i * .11 + .008); gain.gain.exponentialRampToValueAtTime(.001, start + i * .11 + .19);
        oscillator.connect(gain).connect(audio.destination); oscillator.start(start + i * .11); oscillator.stop(start + i * .11 + .2);
      });
    } catch { /* Sound is optional and never blocks a rental. */ }
  }
  function consumeEvents() {
    let important = '';
    const events = rental.drainEvents();
    for (const event of events) {
      const car = state().cars.find((c) => c.id === event.carId);
      if (event.kind === 'returned') { important = `${car.model} kembali ${event.outcome === 'late' ? 'terlambat' : 'normal'}. Pelunasan ${money(event.balancePaid)}. Tap mobil untuk periksa; rincian di Perjalanan.`; chime('returned'); }
      else if (event.kind === 'inspected') important = `${car.model} diperiksa. Cek kebersihan, BBM, dan kondisi.`;
      else if (event.kind === 'cared') important ||= `${E.CARE[event.action].label} ${car.model} selesai`;
      else if (event.kind === 'day') important = `Hari ${event.day} selesai. Omzet ${short(event.revenue)}${event.bonus ? `, bonus +${short(event.bonus)}` : ''}`;
      else if (event.kind === 'expired') {
        if (view?.kind === 'customer' && event.ids.includes(view.id)) view = null;
        important ||= 'Pelanggan pulang. Layani antrean berikutnya.';
      }
      else if (event.kind === 'unlocked') chime('unlocked');
    }
    if (important) announce(important, 3900);
    return events.length > 0;
  }
  function setDock(open) {
    dockOpen = open; $('rental-nav').hidden = !open; $('game').classList.toggle('dock-open', open);
    $('dock-toggle').setAttribute('aria-expanded', String(open));
    $('dock-toggle').setAttribute('aria-label', open ? 'Lipat menu rental' : 'Buka menu rental');
    const symbol = $('dock-toggle').querySelector('use'); if (symbol) symbol.setAttribute('href', open ? '#i-close' : '#i-menu');
    world?.invalidate();
  }
  function closeView() { view = null; setDock(false); render(); world?.invalidate(); }
  function pick(target) {
    if (!target || paused || graphicsLost) return;
    setDock(false);
    if (target.kind === 'customer') {
      if (!state().requests.some((r) => r.id === target.id)) return;
      view = view?.kind === 'customer' && view.id === target.id ? null : { kind: 'customer', id: target.id };
    } else if (target.kind === 'car') {
      const car = state().cars.find((c) => c.id === target.id);
      if (!car) return;
      if (view?.kind === 'customer') {
        const id = view.id, result = rental.dispatch(id, car.id);
        if (result.confirmationRequired) { pendingDispatch = { id, carId: car.id }; openPause('confirm-dispatch'); return; }
        if (result.ok) { world?.board(id, car.id); view = null; save(); consumeEvents(); }
        else { view.problem = result.message; view.problemCar = car.id; }
        announce(result.message); render(); world?.invalidate(); return;
      }
      view = view?.kind === 'car' && view.id === target.id ? null : { kind: 'car', id: target.id };
    } else if (target.kind === 'staff') view = target.id === 'admin' ? { kind: 'office' } : { kind: 'zone', id: target.id === 'cleaner' ? 'wash' : 'service' };
    else if (target.kind === 'zone') view = { kind: 'zone', id: target.id };
    render(); world?.invalidate();
  }
  function head(title, eyebrow = '', back = false) {
    return `<div class="context-head"><div>${eyebrow ? `<p class="eyebrow">${eyebrow}</p>` : ''}<h2>${title}</h2></div><button type="button" class="close" data-action="${back ? 'office' : 'close'}" aria-label="${back ? 'Kembali ke buku rental' : 'Tutup pilihan'}">${icon('close')}</button></div>`;
  }
  function customerMarkup(r) {
    const need = E.NEEDS[r.persona], best = E.findCar(state(), r), risk = E.riskInfo(r), c = r.contract;
    const fitText = best ? `Tap ${safe(best.model)} yang ditandai di lot.` : 'Belum ada mobil siap. Periksa atau rawat armada.';
    const expanded = !c.reviewed || view.contractOpen;
    if (!expanded) return `${head('Pilih mobil cocok', `${safe(r.name)} · BK-${String(r.id).padStart(3, '0')}`)}<div class="need-summary">${icon(need.icon)}<span>${need.label}</span><strong class="booking-fare">${short(r.payout)}</strong></div><p class="hint-line">DP ${money(c.downPayment)} · sisa ${money(r.payout - c.downPayment)}</p><p class="risk-summary">${risk.label}${risk.requiresConfirmation ? ' · perlu konfirmasi' : ''}</p><p class="hint-line">${safe(view.problem || fitText)}</p>${view.problemCar ? `<button class="text-button" data-action="view-car" data-id="${view.problemCar}">Lihat kondisi mobil pilihan</button>` : ''}<div class="actions"><button class="subtle" data-action="contract-details">Lihat kontrak</button><button class="subtle" data-action="decline" data-id="${r.id}">Tolak order</button></div>`;
    const details = `<div class="contract-body"><div class="documents"><span><small>KTP fiktif</small>${safe(r.documents.identity)}</span><span><small>Kontrak</small>${safe(r.documents.contract)}</span></div><p class="document-status">${r.verification === 'pending' ? 'Belum dicocokkan' : E.cleared(r) ? 'KTP dan kontrak cocok' : 'Nomor KTP dan kontrak berbeda. Dispatch diblokir.'}</p><dl class="contract-terms"><div><dt>HP fiktif, tidak bisa dihubungi</dt><dd>${safe(c.phone)}</dd></div><div><dt>Tujuan perjalanan</dt><dd>${safe(c.destination)}</dd></div><div><dt>Rute / jadwal pulang</dt><dd>${c.route === 'local' ? 'Dalam kota' : 'Luar kota'} · ${c.schedule === 'tight' ? 'Mepet' : 'Longgar'}</dd></div><div><dt>Status kontak</dt><dd>${c.contact === 'confirmed' ? 'Jadwal pulang terkonfirmasi' : 'Jadwal pulang belum dikonfirmasi'}</dd></div></dl><div class="contract-risk" data-risk="${risk.level}"><strong>${risk.label}</strong>${risk.signals.length ? `<ul>${risk.signals.map((signal) => `<li>${safe(signal)}</li>`).join('')}</ul>` : '<p>Rute, jadwal, dan kontak tidak memberi tanda risiko.</p>'}<p>${riskTerms(risk)}</p></div></div>`;
    return `${head('Tinjau kontrak', `${safe(r.name)} · BK-${String(r.id).padStart(3, '0')} · ${r.orderType === 'premium' ? 'ORDER PREMIUM' : 'ORDER REGULER'}`)}<div class="need-summary">${icon(need.icon)}<span>${need.label}</span></div><div class="booking-meta"><span>${need.seats} kursi · bagasi ${need.bags} · ${r.hours} jam</span><span id="wait-live"></span></div><dl class="contract-money"><div><dt>Total tarif</dt><dd>${money(r.payout)}</dd></div><div><dt>DP saat berangkat</dt><dd>${money(c.downPayment)}</dd></div><div><dt>Sisa saat kembali</dt><dd>${money(r.payout - c.downPayment)}</dd></div></dl>${details}${r.verification === 'pending' ? `<div class="actions"><button class="subtle" data-action="verify" data-id="${r.id}">${icon('document')} Cek KTP & kontrak</button></div>` : ''}${r.verification !== 'rejected' ? `<div class="actions">${!c.reviewed ? `<button class="primary" data-action="review" data-id="${r.id}">Sudah ditinjau, pilih mobil</button>` : '<button class="primary" data-action="contract-details">Kembali pilih mobil</button>'}</div>` : ''}<button class="text-button" data-action="decline" data-id="${r.id}">${r.verification === 'rejected' ? 'Tolak tanpa penalti' : 'Tolak order tanpa penalti'}</button>`;
  }
  function riskTerms(risk) { return risk.requiresConfirmation ? `Peluang terlambat ${Math.round(risk.lateChance * 100)}%. Tambahan maksimal ${risk.maxDelay} dtk aktif, biaya pemulihan maksimal ${money(risk.maxRecoveryCost)}. Mobil tetap kembali.` : 'Kembali normal tanpa biaya pemulihan. Mobil tetap perlu diperiksa.'; }
  function statMarkup(label, value, threshold) {
    return `<div class="stat ${value < threshold ? 'low' : ''}"><span>${label}<b>${Math.round(value)}%</b></span><i aria-hidden="true"><span style="width:${value}%"></span></i></div>`;
  }
  function operationText(c) {
    if (c.status === 'rented') return `${c.rental.outcome.kind === 'late' && c.timer <= c.rental.outcome.delay ? 'Terlambat' : 'Disewa'} · ${c.rental.name.split(' ')[0]} · kembali ${Math.ceil(c.timer)} dtk`;
    if (c.status === 'inspecting') return `Memeriksa bodi, BBM, kabin · ${Math.ceil(c.timer)} dtk`;
    if (c.status === 'care') return `${c.care.phase === 'queued' ? 'Antre' : c.care.phase === 'moving' ? 'Menuju area' : c.care.phase === 'returning' ? 'Kembali ke parkir' : E.CARE[c.care.action].working}${c.care.phase === 'queued' ? '' : ` · ${Math.ceil(c.timer)} dtk`}`;
    return c.needsInspection ? c.lastReport || 'Mobil kembali, periksa dulu.' : E.ready(c) ? 'Siap disewa lagi' : 'Masih perlu perawatan';
  }
  function carMarkup(c) {
    const m = E.MODELS[c.model];
    const sellControl = c.status === 'idle' && !c.needsInspection ? `<div class="actions"><button class="subtle" data-action="sell" data-id="${c.id}" ${state().cars.length <= 1 ? 'disabled' : ''}>${state().cars.length <= 1 ? 'Mobil terakhir' : view?.sellConfirm ? `Yakin jual ${short(E.salePrice(c))}?` : `Jual mobil · ${short(E.salePrice(c))}`}</button></div>` : '';
    const controls = c.status !== 'idle' ? '' : c.needsInspection ? `<div class="actions"><button class="primary" data-action="inspect" data-id="${c.id}">${icon('inspect')} Periksa mobil</button></div>` : `<div class="care-actions">${Object.entries(E.CARE).map(([action, item]) => {
      const locked = !state().zones[action], cost = rental.careCost(action);
      return `<button type="button" data-action="${locked ? 'zone' : 'care'}" data-zone="${action}" data-id="${c.id}" data-care="${action}" ${!locked && (c[item.stat] >= 100 || state().cash < cost) ? 'disabled' : ''} class="${c[item.stat] < ({ clean: 85, fuel: 65, condition: 85 }[item.stat]) ? 'needed' : ''}">${icon(locked ? 'lock' : item.icon)}${item.label}<small>${locked ? 'Buka bengkel' : c[item.stat] >= 100 ? 'Prima' : short(cost)}</small></button>`;
    }).join('')}</div>${sellControl}`;
    return `${head(`${safe(c.model)} <span class="muted">· ${m.seats} kursi</span>`, safe(c.plate))}<p class="operation-copy" id="operation-live">${safe(operationText(c))}</p>${c.status === 'rented' ? `<p class="hint-line">Tarif ${money(c.rental.payout)} · DP diterima ${money(c.rental.payment.dpReceived)} · sisa ${money(c.rental.payment.balanceDue)}</p>` : ''}${c.needsInspection ? '' : `<div class="stats">${statMarkup('Bersih', c.clean, 65)}${statMarkup('BBM', c.fuel, 35)}${statMarkup('Kondisi', c.condition, 55)}</div>`}${controls}`;
  }
  function zoneMarkup(id) {
    const z = E.ZONES[id];
    if (!z) return '';
    if (!state().zones[id]) {
      const shortfall = Math.max(0, z.cost + E.RESERVE - state().cash), tripShortfall = Math.max(0, z.trips - state().totalTrips);
      const description = id === 'service' ? 'Rawat bodi dan mesin. Membuka pembelian Innova.' : id === 'expansion' ? 'Tiga tempat parkir tambahan, jadi delapan mobil.' : 'Fortuner, Pajero, dan BMW tersedia untuk dibeli.';
      return `${head(z.label, 'PENGEMBANGAN LOT')}<p>${description}</p><p class="book-note">Kas ${short(state().cash)} · biaya ${short(z.cost)}</p><div class="actions"><button class="primary" data-action="unlock" data-zone="${id}" ${tripShortfall || shortfall ? 'disabled' : ''}>${icon('lock')} Buka · ${short(z.cost)}</button></div><p class="hint-line muted">${tripShortfall ? `${tripShortfall} perjalanan lagi dari syarat ${z.trips}.` : shortfall ? `Perlu ${short(shortfall)} lagi, termasuk cadangan.` : 'Cadangan Rp100 rb tetap disisihkan.'}</p>`;
    }
    if (!E.CARE[id]) return `${head(z.label)}<p>Zona sudah terbuka.</p>`;
    const care = E.CARE[id], cars = state().cars.filter((c) => c.status === 'idle' && (c.needsInspection || c[care.stat] < 100));
    const busy = state().cars.filter((c) => c.care?.action === id);
    return `${head(z.label, `${busy.length ? `${busy.length} mobil ditangani / antre` : 'SATU BAY · ANTREAN OTOMATIS'} · ${short(rental.careCost(id))}`)}${cars.length ? `<div class="zone-options">${cars.map((c) => `<button class="zone-option" data-action="${c.needsInspection ? 'view-car' : 'care'}" data-id="${c.id}" data-care="${id}" ${!c.needsInspection && state().cash < rental.careCost(id) ? 'disabled' : ''}><span>${safe(c.model)}<small>${c.needsInspection ? 'Periksa pengembalian dulu' : `${Math.round(c[care.stat])}% ${care.stat === 'clean' ? 'bersih' : care.stat === 'fuel' ? 'BBM' : 'kondisi'}`}</small></span><b>${c.needsInspection ? 'Periksa' : `${care.label} ${icon('arrow')}`}</b></button>`).join('')}</div>` : `<p class="muted">${busy.length ? 'Kru sedang menangani mobil. Mobil berikutnya akan antre.' : 'Semua mobil prima atau sedang disewa.'}</p>`}${id === 'wash' || id === 'service' ? `<button class="text-button" data-action="team">Rekrut ${id === 'wash' ? 'petugas cuci' : 'mekanik'} otomatis</button>` : ''}`;
  }
  function officeMarkup() {
    const s = state();
    const goal = E.goal(s), targetRevenue = Math.min(s.dayRevenue, goal), goalPercent = Math.round(targetRevenue / goal * 100);
    const milestone = (zone, label) => {
      const required = E.ZONES[zone].trips, trips = Math.min(s.totalTrips, required), unlocked = s.zones[zone];
      const status = unlocked ? 'Terbuka' : trips >= required ? 'Syarat perjalanan terpenuhi' : `${required - trips} perjalanan lagi`;
      const statusMarkup = unlocked || trips >= required ? `<p class="progress-detail">${status}</p>` : '';
      return `<div class="progress-item"><div class="progress-heading"><strong>${label}</strong><span>${trips} / ${required} perjalanan</span></div><div class="progress-track" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${required}" aria-valuenow="${trips}" aria-valuetext="${trips} dari ${required} perjalanan"><span style="width:${Math.round(trips / required * 100)}%"></span></div>${statusMarkup}</div>`;
    };
    const bonusNote = targetRevenue >= goal ? 'Target tercapai. Bonus Rp125 rb saat hari ditutup.' : 'Bonus Rp125 rb saat target tercapai dan hari ditutup.';
    return `${head('Buku rental', `HARI ${s.day} · ${E.clock(s)} · rating ${s.rating.toLocaleString('id-ID', { maximumFractionDigits: 2 })} / 5`)}<div class="balance-line"><strong>${money(s.cash)}</strong><small>${s.cars.length}/${E.capacity(s)} mobil</small></div><section class="admin-progress" aria-label="Progres rental"><div class="progress-item"><div class="progress-heading"><strong>Target omzet harian</strong><span>${short(s.dayRevenue)} / ${short(goal)}</span></div><div class="progress-track" role="progressbar" aria-label="Target omzet harian" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${goalPercent}" aria-valuetext="${money(s.dayRevenue)} dari ${money(goal)}"><span style="width:${goalPercent}%"></span></div><p class="progress-detail">${bonusNote}</p></div>${milestone('expansion', 'Lot +3 mobil')}${milestone('premium', 'Armada premium')}</section><button class="journey-entry" data-action="bank">${icon('bank')}<span>Bank rental<small>Simpanan ${short(s.finance.savings)}, utang ${short(s.debt)}</small></span>${icon('arrow')}</button><div class="book-actions"><button data-action="shop">${icon('car')} Beli mobil</button><button data-action="team">${icon('team')} Tim rental</button><button data-action="journeys">${icon('clock')} Buku Perjalanan</button><button data-action="pause">${icon('pause')} Jeda & simpan</button></div><div class="book-foot"><button class="text-button" data-action="zone" data-zone="premium">${s.zones.premium ? 'Armada premium terbuka' : 'Buka armada premium'}</button><span class="eyebrow">${storageOK ? 'Tersimpan' : 'Belum tersimpan'}</span></div>`;
  }
  function flowMarkup() {
    const s = state(), f = E.financeSummary(s), d = s.finance.day;
    const rows = [['Sewa: DP + pelunasan', s.dayRevenue], ['Bonus target', d.bonus], ['Pinjaman masuk', d.loans], ['Tarik dari simpanan', d.withdrawn], [f.partialDay ? 'Biaya lain & cicilan lama' : 'Biaya usaha & pengembangan', -(s.dayExpenses - d.repayments)], [f.partialDay ? 'Cicilan sejak pembaruan' : 'Cicilan pokok utang', -d.repayments], ['Pindah ke simpanan', -d.saved]];
    return `<div class="flow-summary"><h3>Arus kas hari ${s.day}</h3><dl class="flow-totals"><div><dt>Kas masuk</dt><dd data-finance="incoming">${money(f.incoming)}</dd></div><div><dt>Kas keluar</dt><dd data-finance="outgoing">${money(f.outgoing)}</dd></div></dl><p class="flow-change"><span>Perubahan kas${f.partialDay ? ' tercatat' : ''}</span><strong data-finance="change">${f.cashChange < 0 ? '−' : '+'}${money(Math.abs(f.cashChange))}</strong></p>${f.partialDay ? '<p class="bank-note">Hari migrasi: arus kas parsial. Sewa dan biaya lama tetap ada, termasuk cicilan lama yang belum dipisahkan. Pinjaman, bonus, dan transfer sebelum pembaruan tidak direkonstruksi.</p>' : ''}<dl class="flow-breakdown">${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value < 0 ? '−' : '+'}${money(Math.abs(value))}</dd></div>`).join('')}</dl><p class="bank-note">Transfer simpanan dan pinjaman bukan omzet. Perubahan kas bukan laba.</p></div>`;
  }
  function bankAmounts(action) {
    return `<div class="bank-amounts">${E.BANK.transferSteps.map((amount) => `<button data-action="bank-prepare" data-bank="${action}" data-amount="${amount}" ${E.bankQuote(state(), action, amount).ok ? '' : 'disabled'}>${short(amount)}</button>`).join('')}</div>`;
  }
  function bankMarkup() {
    const s = state(), f = E.financeSummary(s), section = view.section || 'summary', quote = E.bankQuote(s, 'emergency');
    const tabs = `<div class="bank-switch" role="group" aria-label="Layanan bank">${[['summary', 'Ringkasan'], ['savings', 'Simpanan'], ['loans', 'Pinjaman']].map(([id, label]) => `<button data-action="bank-section" data-section="${id}" aria-pressed="${id === section}">${label}</button>`).join('')}</div>`;
    let body;
    if (section === 'savings') body = `<div class="bank-balance"><span>Saldo simpanan</span><strong data-finance="savings">${money(s.finance.savings)}</strong></div><p>Simpanan tidak terpakai otomatis untuk mobil atau perawatan. Tarik kembali saat dibutuhkan. Tanpa bunga atau biaya.</p><section class="bank-section"><h3>Simpan dari kas</h3><p class="bank-note">Kas tersedia ${money(s.cash)}. Minimal Rp100 rb tetap di kas.</p>${bankAmounts('deposit')}</section><section class="bank-section"><h3>Tarik ke kas</h3>${bankAmounts('withdraw')}<button class="subtle bank-wide" data-action="bank-prepare" data-bank="withdraw" data-amount="${s.finance.savings}" ${E.bankQuote(s, 'withdraw', s.finance.savings).ok ? '' : 'disabled'}>Tarik semua simpanan</button><p class="bank-note">Transfer internal, bukan pendapatan atau biaya. Tidak menambah target harian.</p></section>`;
    else if (section === 'loans') body = `<div class="bank-balance"><span>Pokok utang tersisa</span><strong data-finance="debt">${money(s.debt)}</strong></div><p>Tanpa bunga, biaya, atau jatuh tempo. Cicilan otomatis 10% dari setiap DP dan pelunasan, paling banyak sisa utang.</p><p class="bank-note">Cicilan hari ini ${money(f.repayments)}${f.partialDay ? ' sejak pembaruan' : ''}. Pinjaman tidak menambah omzet.</p><section class="bank-section"><h3>Cicil dari kas</h3>${bankAmounts('repay')}<button class="subtle bank-wide" data-action="bank-prepare" data-bank="repay" data-amount="${s.debt}" ${E.bankQuote(s, 'repay', s.debt).ok ? '' : 'disabled'}>Lunasi ${money(s.debt)}</button><p class="bank-note">Cicilan manual menyisakan kas Rp100 rb. Tidak mengubah cicilan yang sudah tercatat pada perjalanan.</p></section><section class="bank-section"><h3>Dana darurat</h3><p>Pinjam ${money(E.BANK.emergencyAmount)} bila kas + simpanan di bawah Rp100 rb. Batas utang ${money(E.BANK.debtCap)}.</p><button class="primary bank-wide" data-action="bank-prepare" data-bank="emergency" ${quote.ok ? '' : 'disabled'}>Pinjam Rp250 rb</button><p class="bank-note" data-bank-eligibility>${quote.ok ? 'Tersedia. Baca perubahan saldo sebelum mengonfirmasi.' : safe(quote.message)}</p></section>`;
    else body = `<div class="bank-balance"><span>Kas operasional</span><strong data-finance="cash">${money(s.cash)}</strong></div><dl class="bank-balances"><div><dt>Simpanan</dt><dd>${money(s.finance.savings)}</dd></div><div><dt>Pokok utang</dt><dd>${money(s.debt)}</dd></div><div><dt>Total kas + simpanan</dt><dd>${money(f.liquid)}</dd></div><div><dt>Tagihan sewa aktif</dt><dd>${money(f.receivable)}</dd></div></dl><p class="bank-note">Tagihan belum masuk kas. DP yang sudah diterima tidak ditagih lagi.</p><section class="bank-section">${flowMarkup()}</section>`;
    return `<div class="bank-header">${head('Bank rental')}${tabs}</div>${body}`;
  }
  function fleetMarkup() {
    const s = state(), ready = s.cars.filter(E.ready).length, rented = s.cars.filter((c) => c.status === 'rented').length;
    return `${head('Armada', `${s.cars.length}/${E.capacity(s)} mobil di rental`)}<p>${ready} siap, ${rented} disewa, ${s.cars.length - ready - rented} perlu ditangani / dirawat.</p><div class="actions"><button class="primary" data-action="shop">${icon('plus')} Beli mobil</button></div><ol class="fleet-list">${s.cars.map((c) => `<li><button class="fleet-car" data-action="view-car" data-id="${c.id}"><img src="design/v3-art/car-${c.model.toLowerCase()}-three-quarter.png" width="840" height="600" alt=""><span><strong>${safe(c.model)}</strong><small>${safe(c.plate)}</small><small data-fleet-operation="${c.id}">${safe(operationText(c))}</small></span>${icon('arrow')}</button></li>`).join('')}</ol>`;
  }
  const bookingLabel = (id) => `BK-${String(id).padStart(3, '0')}`;
  function activeStatus(c) { return c.rental.outcome.kind === 'late' && c.timer <= c.rental.outcome.delay ? 'Terlambat' : 'Disewa'; }
  function estimateText(c) {
    const eta = E.returnEstimate(state(), c.timer);
    return `Hari ${eta.day} pukul ${eta.time} (${Math.ceil(c.timer)} dtk aktif lagi)`;
  }
  function activeTripMarkup(c) {
    const r = c.rental;
    return `<li class="trip-record" data-active-booking="${r.id}"><div class="trip-heading"><h3>${safe(c.model)}</h3><strong data-trip-status="${r.id}" class="trip-status">${activeStatus(c)}</strong></div><p class="trip-identity">${safe(c.plate)}</p><p class="trip-customer">${bookingLabel(r.id)} · ${safe(r.name)}</p><dl class="trip-money"><div class="trip-eta"><dt>Estimasi kembali</dt><dd data-trip-eta="${r.id}">${estimateText(c)}</dd></div><div><dt>DP diterima</dt><dd>${money(r.payment.dpReceived)}</dd></div><div><dt>Sisa tagihan</dt><dd>${money(r.payment.balanceDue)}</dd></div></dl></li>`;
  }
  function tripResultMarkup(h) {
    return `<li class="trip-record" data-result-booking="${h.bookingId}"><div class="trip-heading"><h3>${safe(h.model)}</h3><strong class="trip-status">${h.outcome === 'late' ? 'Terlambat' : 'Normal'}</strong></div><p class="trip-identity">${safe(h.plate)}</p><p class="trip-customer">${bookingLabel(h.bookingId)} · ${safe(h.name)}</p><p class="trip-day">Selesai hari ${h.completedDay}</p><dl class="trip-money"><div class="trip-total"><dt>Total tarif</dt><dd>${money(h.totalFare)}</dd></div><div><dt>DP diterima</dt><dd>${money(h.downPayment)}</dd></div><div><dt>Pelunasan</dt><dd>${money(h.settlement)}</dd></div><div><dt>Biaya pemulihan</dt><dd>${money(h.recoveryCost)}</dd></div><div><dt>Cicilan dana darurat</dt><dd>${money(h.installmentsPaid)}${h.installmentsKnown ? '' : ' tercatat'}</dd></div></dl>${h.installmentsKnown ? '' : '<p class="trip-note">Cicilan dari DP lama belum diketahui lengkap; angka ini hanya cicilan yang masih tercatat.</p>'}</li>`;
  }
  function journeysMarkup() {
    const active = state().cars.filter((c) => c.status === 'rented'), history = view.section === 'results';
    const rows = history ? state().tripHistory.map(tripResultMarkup) : active.map(activeTripMarkup);
    return `${head('Buku Perjalanan', '', true)}<div class="journey-switch" role="group" aria-label="Daftar perjalanan"><button data-action="journey-active" aria-pressed="${!history}">Sewa aktif (${active.length})</button><button data-action="journey-results" aria-pressed="${history}">20 hasil terakhir</button></div><p class="journey-note">${history ? `${state().tripHistory.length} hasil tercatat, terbaru di atas. DP + pelunasan = total tarif. Biaya pemulihan dan cicilan adalah pengeluaran terpisah.` : 'Waktu game, bukan jam nyata. Sewa berhenti saat jeda atau tab tidak aktif.'}</p>${rows.length ? `<ol class="trip-list" aria-label="${history ? 'Hasil perjalanan terakhir' : 'Sewa aktif'}">${rows.join('')}</ol>` : `<div class="journey-empty">${icon(history ? 'book' : 'car')}<h3>${history ? 'Belum ada hasil tercatat' : 'Belum ada sewa aktif'}</h3><p>${history ? 'Hasil baru dicatat saat mobil kembali. Perjalanan yang selesai sebelum pembaruan tidak dibuat ulang.' : 'Tap pelanggan, tinjau kontrak, lalu pilih mobil yang cocok untuk memulai perjalanan.'}</p></div>`}<button class="text-button" data-action="office">Kembali ke admin</button>`;
  }
  function shopMarkup() {
    const model = modelNames[selectedModel], m = E.MODELS[model], unlocked = rental.modelUnlocked(model), s = state();
    const full = s.cars.length >= E.capacity(s), shortage = Math.max(0, m.price + E.RESERVE - s.cash);
    return `${head(model, `BELI MOBIL · ${selectedModel + 1} / 8`, true)}<div class="shop-stage"><button class="prev" data-action="model-prev" aria-label="Model sebelumnya">${icon('arrow')}</button><img src="design/v3-art/car-${model.toLowerCase()}-three-quarter.png" width="840" height="600" alt="${model}, render tiga perempat V3 tanpa logo"><button data-action="model-next" aria-label="Model berikutnya">${icon('arrow')}</button></div><div class="shop-details"><span>${m.seats} kursi · bagasi ${m.bags}</span><b>${money(m.price)}</b></div><p class="shop-caption">${short(m.rate)} / 4 jam · kas ${short(s.cash)}</p><div class="actions"><button class="primary" data-action="${!unlocked || full && !s.zones.expansion ? 'zone' : 'buy'}" data-zone="${!unlocked ? model === 'Innova' ? 'service' : 'premium' : 'expansion'}" data-model="${model}" ${unlocked && (full && s.zones.expansion || !full && shortage) ? 'disabled' : ''}>${icon(unlocked ? 'plus' : 'lock')}${!unlocked ? model === 'Innova' ? 'Buka bengkel dulu' : 'Buka armada premium' : full ? s.zones.expansion ? 'Lot penuh' : 'Perluas lot dulu' : `Beli ${model}`}</button></div>${unlocked && shortage && !full ? `<p class="shop-caption">Kurang ${short(shortage)}, termasuk cadangan Rp100 rb.</p>` : ''}`;
  }
  function teamMarkup() {
    return `${head('Tim rental', 'OTOMATISASI & PEMASARAN', true)}${Object.entries(E.TEAM).map(([role, item]) => {
      const level = state().upgrades[role], cost = item.cost * (level + 1), enabled = level < 3 && state().cash >= cost + E.RESERVE && (role !== 'mechanic' || state().zones.service);
      return `<div class="team-row"><span><strong>${item.label} · Lv.${level}</strong><small>${role === 'cleaner' ? 'Cuci otomatis di bawah 85%. Tarif Rp18 rb.' : role === 'mechanic' ? 'Servis otomatis di bawah 85%. Tarif Rp85 rb.' : 'Pelanggan datang lebih sering.'}</small></span><button data-action="hire" data-role="${role}" ${enabled ? '' : 'disabled'}>${level === 3 ? 'Maksimal' : short(cost)}</button></div>`;
    }).join('')}<p class="shop-caption">Inspeksi dan BBM tetap manual. Kru mengantre satu mobil per bay.</p>`;
  }
  function ledgerMarkup() {
    const labels = { capital: 'Modal', rental: 'Pendapatan sewa', 'down-payment': 'DP sewa', recovery: 'Pemulihan', care: 'Perawatan', upgrade: 'Pengembangan', bonus: 'Bonus', loan: 'Pinjaman, bukan omzet', repayment: 'Cicilan pokok', 'savings-deposit': 'Transfer internal', 'savings-withdrawal': 'Transfer internal', sale: 'Penjualan mobil' };
    return `${head('Catatan kas', `HARI ${state().day}`, true)}${flowMarkup()}<h3>40 transaksi terakhir</h3>${state().ledger.length ? `<ul class="ledger">${state().ledger.map((l) => `<li><span>${safe(l.label)}<small>Hari ${l.day} · ${l.time}<br>${labels[l.kind]}</small></span><b class="${l.amount < 0 ? 'out' : ''}">${l.amount > 0 ? '+' : '−'}${money(Math.abs(l.amount))}</b></li>`).join('')}</ul>` : '<p class="bank-note">Belum ada transaksi. Pendapatan, biaya, dan transfer berikutnya akan tercatat di sini.</p>'}`;
  }
  function destination() {
    if (['bank', 'journeys', 'ledger'].includes(view?.kind)) return view.kind;
    if (view?.kind === 'fleet' || view?.kind === 'shop' || view?.kind === 'car') return 'fleet';
    return ['office', 'team', 'zone'].includes(view?.kind) ? 'office' : '';
  }
  function nextStep() {
    const s = state(), returned = s.cars.filter((c) => c.status === 'idle' && c.needsInspection);
    const officeTarget = { kind: 'staff', id: 'admin' };
    if (!storageOK) return { label: 'Simpan diblokir: unduh JSON', hint: 'Buka Admin untuk mengunduh simpanan sebelum menutup game.', action: 'pause', worldTarget: officeTarget };
    if (returned.length) {
      const car = returned[0];
      return { label: `${returned.length} mobil perlu diperiksa`, hint: `Tap ${car.model} yang ditandai untuk periksa pengembalian.`, kind: 'car', id: car.id, worldTarget: { kind: 'car', id: car.id } };
    }
    const order = s.requests.find((r) => r.verification === 'verified' && E.cleared(r) && !E.riskInfo(r).requiresConfirmation && E.findCar(s, r));
    if (order) return { label: `Tinjau order ${order.name.split(' ')[0]}`, hint: `Tap ${order.name.split(' ')[0]} yang ditandai, lalu tinjau kontrak.`, kind: 'customer', id: order.id, worldTarget: { kind: 'customer', id: order.id } };
    const car = s.cars.find((c) => c.status === 'idle' && !c.needsInspection && !E.ready(c));
    if (car) return { label: 'Rawat mobil agar siap', hint: `Tap ${car.model} yang ditandai untuk melihat perawatannya.`, kind: 'car', id: car.id, worldTarget: { kind: 'car', id: car.id } };
    if (s.cars.some((c) => c.status === 'rented')) return { label: 'Pantau perjalanan aktif', hint: 'Buka Buku Perjalanan untuk melihat mobil yang sedang disewa.', kind: 'journeys', section: 'active', worldTarget: officeTarget };
    return { label: 'Pantau progres rental', hint: 'Buka Admin untuk target harian dan progres armada.', kind: 'office', worldTarget: officeTarget };
  }
  function hud() {
    const s = state(), set = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
    activeStep = nextStep();
    $('hud').hidden = view?.kind === 'customer';
    set('hud-cash', hudMoney(s.cash));
    $('hud-cash').title = `Kas operasional ${money(s.cash)}. Buka bank.`;
    const cashButton = $('hud-cash').closest?.('button'); cashButton?.setAttribute('aria-label', `Kas operasional ${money(s.cash)}. Buka bank.`);
    set('hud-day', s.day > 999 ? `H ${(s.day / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} rb` : `Hari ${s.day}`); set('hud-clock', paused ? 'Jeda' : E.clock(s));
    $('hud-day').title = `Hari ${s.day}`;
    const rented = s.cars.filter((c) => c.status === 'rented').length, activity = s.requests.length + rented;
    for (const id of ['dock-count', 'admin-count']) { set(id, String(activity)); $(id).hidden = !activity; }
    $('dock-toggle').title = `Menu rental. ${s.requests.length} order, ${rented} sewa aktif.`;
    const target = activeStep.worldTarget;
    $('coach').dataset.targetKind = target?.kind || ''; $('coach').dataset.targetId = target ? String(target.id) : '';
    set('coach', activeStep.hint || activeStep.label);
    $('coach').hidden = Boolean(view || paused || graphicsLost);
    $('camera-reset').hidden = Boolean(view || paused || graphicsLost);
  }
  function render() {
    if (held) { pendingRender = true; return; }
    pendingRender = false;
    if (view?.kind === 'customer' && !state().requests.some((r) => r.id === view.id)) view = null;
    if (view?.kind === 'car' && !state().cars.some((c) => c.id === view.id)) view = null;
    let markup = '';
    if (view?.kind === 'customer') markup = customerMarkup(state().requests.find((r) => r.id === view.id));
    else if (view?.kind === 'car') markup = carMarkup(state().cars.find((c) => c.id === view.id));
    else if (view?.kind === 'zone') markup = zoneMarkup(view.id);
    else if (view?.kind === 'office') markup = officeMarkup();
    else if (view?.kind === 'shop') markup = shopMarkup();
    else if (view?.kind === 'team') markup = teamMarkup();
    else if (view?.kind === 'ledger') markup = ledgerMarkup();
    else if (view?.kind === 'journeys') markup = journeysMarkup();
    else if (view?.kind === 'bank') markup = bankMarkup();
    else if (view?.kind === 'fleet') markup = fleetMarkup();
    panel.hidden = !markup;
    $('game').classList.toggle('panel-open', Boolean(markup));
    panel.classList.toggle('contract-panel', view?.kind === 'customer' && Boolean(markup) && (!state().requests.find((r) => r.id === view.id).contract.reviewed || Boolean(view.contractOpen)));
    panel.classList.toggle('contract-summary', view?.kind === 'customer' && Boolean(markup) && state().requests.find((r) => r.id === view.id).contract.reviewed && !view.contractOpen);
    panel.classList.toggle('journey-panel', view?.kind === 'journeys');
    for (const kind of ['bank', 'fleet', 'ledger']) panel.classList.toggle(`${kind}-panel`, view?.kind === kind);
    const active = destination();
    for (const button of document.querySelectorAll('.bottom-nav [data-destination]')) button.setAttribute('aria-pressed', String(active === button.dataset.destination));
    if (markup !== panelMarkup) {
      const scroll = panel.scrollTop;
      panel.innerHTML = markup; panelMarkup = markup; panel.scrollTop = scroll;
    }
    live(); world?.invalidate();
  }
  function live() {
    hud();
    if (view?.kind === 'fleet') for (const c of state().cars) {
      const label = panel.querySelector(`[data-fleet-operation="${c.id}"]`);
      if (label && label.textContent !== operationText(c)) label.textContent = operationText(c);
    }
    if (view?.kind === 'customer') {
      const r = state().requests.find((r) => r.id === view.id);
      if (r && $('wait-live')) $('wait-live').textContent = `Sisa ${Math.ceil(r.patience)} dtk`;
    }
    if (view?.kind === 'car' && $('operation-live')) {
      const c = state().cars.find((c) => c.id === view.id); if (c) $('operation-live').textContent = operationText(c);
    }
    if (view?.kind === 'journeys' && view.section !== 'results') {
      for (const c of state().cars.filter((c) => c.status === 'rented')) {
        const status = panel.querySelector(`[data-trip-status="${c.rental.id}"]`), eta = panel.querySelector(`[data-trip-eta="${c.rental.id}"]`);
        if (status) status.textContent = activeStatus(c);
        if (eta) eta.textContent = estimateText(c);
      }
    }
  }
  function openPause(kind = 'pause') {
    if (kind !== 'confirm-bank') pendingBank = null;
    if (kind !== 'confirm-dispatch') pendingDispatch = null;
    if (kind !== 'confirm-import') pendingImport = null;
    paused = true; last = performance.now();
    let content;
    if (kind === 'confirm-bank' && pendingBank) {
      const s = state(), { action, amount } = pendingBank;
      const title = { deposit: 'Simpan dari kas?', withdraw: 'Tarik ke kas?', repay: 'Cicil pokok utang?', emergency: 'Ambil dana darurat?' }[action];
      const changes = [['Kas operasional', s.cash, s.cash + (action === 'withdraw' || action === 'emergency' ? amount : -amount)], ...(action === 'deposit' || action === 'withdraw' ? [['Simpanan', s.finance.savings, s.finance.savings + (action === 'deposit' ? amount : -amount)]] : [['Pokok utang', s.debt, s.debt + (action === 'emergency' ? amount : -amount)]])];
      content = `<h2 id="pause-title">${title}</h2><p class="bank-amount">${money(amount)}</p><dl class="bank-confirm">${changes.map(([label, before, after]) => `<div><dt>${label}, sebelum ke sesudah</dt><dd><span>${money(before)}</span>${icon('arrow')}<strong>${money(after)}</strong></dd></div>`).join('')}</dl><p>${action === 'emergency' ? 'Tanpa bunga, biaya, atau jatuh tempo. Cicilan otomatis 10% setiap DP dan pelunasan, dibatasi sisa utang. Bukan omzet.' : action === 'repay' ? 'Kas minimal Rp100 rb tetap tersedia. Tanpa bunga atau biaya. Riwayat cicilan per perjalanan tidak diubah.' : 'Transfer internal tanpa biaya atau bunga, bukan pendapatan atau biaya usaha. Target harian tidak berubah.'}</p><p class="bank-note">Waktu berhenti. Saldo belum berubah sebelum konfirmasi.</p><div class="dialog-actions"><button class="primary" data-action="confirm-bank">Ya, ${action === 'deposit' ? 'simpan' : action === 'withdraw' ? 'tarik' : action === 'repay' ? 'cicil' : 'pinjam'} ${short(amount)}</button><button data-action="cancel-bank">Batal</button></div>`;
    }
    else if (kind === 'confirm-dispatch' && pendingDispatch) {
      const r = state().requests.find((r) => r.id === pendingDispatch.id), c = state().cars.find((c) => c.id === pendingDispatch.carId);
      if (!r || !c) { pendingDispatch = null; paused = false; return; }
      const risk = E.riskInfo(r);
      content = `<h2 id="pause-title">Order mahal, berani ambil?</h2><p>${safe(c.model)} · BK-${r.id} · ${safe(r.contract.destination)}</p><div class="contract-risk" data-risk="${risk.level}"><strong>${risk.label}</strong><ul>${risk.signals.map((signal) => `<li>${safe(signal)}</li>`).join('')}</ul><p>${riskTerms(risk)}</p></div><p class="confirm-note">Tarif ${money(r.payout)} · DP ${money(r.contract.downPayment)} masuk sekali saat berangkat · sisa ${money(r.payout - r.contract.downPayment)} saat kembali.</p><div class="dialog-actions"><button data-action="cancel-dispatch">Batal, tinjau lagi</button><button class="primary" data-action="confirm-dispatch">Saya paham risiko, berangkat</button></div>`;
    }
    else if (kind === 'reset') content = '<h2 id="pause-title">Buka rental baru?</h2><p>Kas, mobil, zona, dan progres saat ini akan diganti. Unduh simpanan dulu jika ingin menyimpannya.</p><div class="dialog-actions"><button data-action="pause">Batal</button><button class="danger" data-action="confirm-reset">Ya, mulai ulang</button></div>';
    else if (kind === 'confirm-import') content = '<h2 id="pause-title">Pakai simpanan ini?</h2><p>Progres saat ini akan diganti dengan simpanan yang sudah diperiksa. Tidak ada perubahan sebelum kamu menyetujuinya.</p><div class="dialog-actions"><button data-action="pause">Batal</button><button class="primary" data-action="confirm-import">Ya, gunakan simpanan</button></div>';
    else content = `<h2 id="pause-title">Rentalmu menunggu.</h2><p>Waktu, antrean, dan mobil berhenti selama jeda atau saat tab tidak aktif.</p><ul><li>Tap pelanggan, tinjau KTP, tujuan, tarif, DP, dan risiko. Lalu tap mobil yang cocok. Order berisiko meminta konfirmasi.</li><li>Geser area kosong untuk putar dan miringkan kamera. Cubit area kosong untuk zoom. Tap dua kali area kosong atau tombol kamera untuk reset.</li><li>DP mengurangi sisa tagihan. Perjalanan hanya kembali normal atau terlambat dengan biaya terbatas; hasil tetap saat reload.</li><li>Tap mobil kembali, periksa, lalu cuci / isi BBM / servis. Menu bawah membuka admin, bank, armada, perjalanan, dan catatan kas.</li><li>Simpanan terpisah dari kas. Dana darurat tanpa bunga dicicil 10% tiap DP dan pelunasan. Semua transaksi bank meminta konfirmasi.</li><li>Hari berganti tiap 3 menit. Target harian memberi bonus Rp125 rb. Rental berjalan tetap dilanjutkan.</li></ul><p class="save-note">${storageOK ? 'Tersimpan di browser ini, bukan akun cloud. Tidak ada simulasi saat ditutup.' : 'Penyimpanan diblokir. Unduh simpanan sebelum menutup game.'}</p><div class="storage-actions"><button data-action="export">Unduh simpanan</button><button data-action="import">Impor simpanan</button></div><div class="dialog-actions"><button class="primary" data-action="resume">${icon('play')} Lanjut main</button><button class="subtle" data-action="sound">Suara ${sounds ? 'aktif' : 'mati'}</button><button class="text-button" data-action="reset">Mulai ulang rental</button></div>`;
    $('pause-content').innerHTML = content; if (!dialog.open) dialog.showModal(); save(); hud(); world?.invalidate();
  }
  function resume() { pendingImport = null; pendingDispatch = null; pendingBank = null; dialog.close(); paused = false; last = performance.now(); render(); world?.invalidate(); }
  function prepareBank(action, amount) {
    if (paused || graphicsLost) return;
    const s = state(), quote = E.bankQuote(s, action, amount);
    if (!quote.ok) { announce(quote.message); render(); return; }
    pendingBank = { action, amount: quote.amount, cash: s.cash, savings: s.finance.savings, debt: s.debt };
    openPause('confirm-bank');
  }
  function exportSave() {
    const blob = new Blob([JSON.stringify(state(), null, 2)], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `roda-hari-${state().day}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    announce('Simpanan rental diunduh');
  }
  function outcome(result, keepView = true) {
    announce(result.message); if (!keepView && result.ok) view = null;
    consumeEvents(); save(); render(); world?.invalidate();
  }
  document.addEventListener('click', (event) => {
    const b = event.target.closest('button[data-action]'); if (!b || b.disabled) return;
    const action = b.dataset.action, id = Number(b.dataset.id);
    if (action === 'close') closeView();
    else if (action === 'dock-toggle' && !paused && !graphicsLost) setDock(!dockOpen);
    else if (action === 'navigate' && !paused && !graphicsLost) {
      const kind = b.dataset.destination;
      if (!['office', 'bank', 'fleet', 'journeys', 'ledger'].includes(kind)) return;
      view = view?.kind === kind ? null : { kind, section: kind === 'bank' ? 'summary' : 'active' }; render(); panel.scrollTop = 0;
    }
    else if (action === 'camera-reset' && !paused && !graphicsLost) world?.resetCamera();
    else if (action === 'office') { view = { kind: 'office' }; render(); }
    else if (action === 'bank' || action === 'fleet') { view = { kind: action, section: 'summary' }; render(); panel.scrollTop = 0; }
    else if (action === 'bank-section' && view?.kind === 'bank' && ['summary', 'savings', 'loans'].includes(b.dataset.section)) { view.section = b.dataset.section; render(); panel.scrollTop = 0; }
    else if (action === 'bank-prepare') prepareBank(b.dataset.bank, Number(b.dataset.amount));
    else if (action === 'cancel-bank') resume();
    else if (action === 'confirm-bank' && pendingBank && paused && dialog.open && !graphicsLost && !document.hidden) {
      const pending = pendingBank; pendingBank = null;
      const s = state(), unchanged = s.cash === pending.cash && s.finance.savings === pending.savings && s.debt === pending.debt;
      const result = unchanged ? rental.bank(pending.action, pending.amount) : { ok: false, message: 'Saldo berubah. Tinjau transaksi bank sekali lagi.' };
      save(); resume(); outcome(result);
    }
    else if (action === 'journeys') { view = { kind: 'journeys', section: 'active' }; render(); panel.scrollTop = 0; }
    else if ((action === 'journey-active' || action === 'journey-results') && view?.kind === 'journeys') { view.section = action === 'journey-results' ? 'results' : 'active'; render(); panel.scrollTop = 0; }
    else if (action === 'view-car') { view = { kind: 'car', id }; render(); }
    else if (action === 'verify') { if (view) { delete view.problem; delete view.problemCar; } outcome(rental.verify(id)); }
    else if (action === 'review') { if (view) { delete view.problem; delete view.problemCar; view.contractOpen = false; } outcome(rental.review(id)); panel.scrollTop = 0; }
    else if (action === 'contract-details' && view?.kind === 'customer') { view.contractOpen = !view.contractOpen; render(); panel.scrollTop = 0; }
    else if (action === 'cancel-dispatch') resume();
    else if (action === 'confirm-dispatch' && pendingDispatch && !graphicsLost) {
      const { id: requestId, carId } = pendingDispatch;
      pendingDispatch = null;
      const result = rental.dispatch(requestId, carId, { confirmRisk: true });
      if (result.ok) { world?.board(requestId, carId); view = null; }
      save(); resume(); outcome(result);
    }
    else if (action === 'decline') outcome(rental.decline(id), false);
    else if (action === 'inspect') outcome(rental.inspect(id));
    else if (action === 'care') { view = { kind: 'car', id }; outcome(rental.maintain(id, b.dataset.care)); }
    else if (action === 'sell') {
      if (view?.kind === 'car' && view.id === id && !view.sellConfirm) { view.sellConfirm = true; render(); }
      else outcome(rental.sell(id), false);
    }
    else if (action === 'zone') { view = { kind: 'zone', id: b.dataset.zone }; render(); }
    else if (action === 'unlock') outcome(rental.unlock(b.dataset.zone));
    else if (action === 'buy') {
      if (performance.now() - lastPurchase < 400) return;
      lastPurchase = performance.now(); outcome(rental.buy(b.dataset.model));
    }
    else if (action === 'hire') outcome(rental.hire(b.dataset.role));
    else if (action === 'emergency') prepareBank('emergency');
    else if (['shop', 'team', 'ledger'].includes(action)) { view = { kind: action }; render(); }
    else if (action === 'model-prev' || action === 'model-next') { selectedModel = (selectedModel + (action === 'model-next' ? 1 : -1) + 8) % 8; render(); }
    else if (action === 'pause' || action === 'reset') openPause(action);
    else if (action === 'resume') resume();
    else if (action === 'export') exportSave();
    else if (action === 'import') { pendingBank = null; pendingDispatch = null; pendingImport = null; $('import-save').value = ''; $('import-save').click(); }
    else if (action === 'confirm-import' && pendingImport) { rental.replace(pendingImport); pendingImport = null; view = null; world?.reset(); save(); resume(); announce('Simpanan berhasil dimuat'); }
    else if (action === 'confirm-reset') { rental.replace(E.createState()); view = null; world?.reset(); save(); resume(); announce('Rental baru dibuka'); }
    else if (action === 'sound') { sounds = !sounds; try { localStorage.setItem('roda-sound', sounds ? 'on' : 'off'); } catch { storageOK = false; } if (sounds) chime('unlocked'); openPause(); }
    else if (action === 'reload') { save(); location.reload(); }
  });
  $('import-save').addEventListener('change', async (event) => {
    pendingBank = null; pendingDispatch = null; pendingImport = null;
    const file = event.target.files?.[0]; if (!file) return;
    try {
      if (file.size > 256000) throw new Error('Berkas simpanan terlalu besar');
      const data = JSON.parse(await file.text()), next = restore(data);
      if (!next) throw new Error('Berkas bukan simpanan RODA yang valid');
      pendingImport = next; openPause('confirm-import');
    } catch { announce('Simpanan tidak valid. Rentalmu tidak diubah.', 4500); }
  });
  document.addEventListener('pointerdown', () => { held = true; }, { passive: true });
  function release() { held = false; setTimeout(() => { if (pendingRender) render(); }, 0); }
  document.addEventListener('pointerup', release, { passive: true }); document.addEventListener('pointercancel', release, { passive: true });
  window.addEventListener('blur', () => { held = false; });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !dialog.open) closeView();
    if ((event.key === 'Enter' || event.key === ' ') && event.target === canvas && state().requests.length) { event.preventDefault(); pick({ kind: 'customer', id: state().requests[0].id }); }
  });
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); resume(); });
  document.addEventListener('visibilitychange', () => { held = false; last = performance.now(); save(); if (!document.hidden) { render(); world?.invalidate(); } });
  window.addEventListener('pagehide', save);
  window.addEventListener('pageshow', () => { last = performance.now(); world?.invalidate(); });
  function failed(message) { graphicsLost = true; save(); $('graphics-error').hidden = false; $('graphics-message').textContent = message; }
  try {
    world = globalThis.RodaWorldV3.create({ canvas, overlay: $('needs'), getState: state, getGuidance: () => activeStep,
      getSelection: () => ({ requestId: view?.kind === 'customer' ? view.id : null, carId: view?.kind === 'car' ? view.id : null, staffId: view?.kind === 'office' ? 'admin' : view?.kind === 'zone' ? view.id === 'wash' ? 'cleaner' : view.id === 'service' ? 'mechanic' : null : null }),
      isPaused: () => paused || graphicsLost || document.hidden, onPick: pick, onEmptyTap: closeView, onError: failed,
      getSaveWarning: () => !storageOK,
      onReady: () => { graphicsLost = false; $('graphics-error').hidden = true; last = performance.now(); }
    });
  } catch (error) { console.error(error); failed('Mesin 3D tidak berhasil dimuat. Coba muat ulang.'); }
  save(); render();
  if (loadMessage) announce(loadMessage, 6500);
  setInterval(() => {
    const now = performance.now(), dt = Math.min(.5, Math.max(0, (now - last) / 1000)); last = now;
    if (paused || graphicsLost || document.hidden) return;
    rental.tick(dt); saveElapsed += dt;
    if (consumeEvents()) { render(); save(); }
    else live();
    if (saveElapsed >= 4) { saveElapsed = 0; save(); }
  }, 200);
  // Diagnostics contain snapshots, not mutation commands or a gameplay cheat endpoint.
  globalThis.RodaApp = Object.freeze({ inspect: () => ({ state: JSON.parse(JSON.stringify(state())), view: view ? { ...view } : null, paused, graphicsLost, storageOK, world: world?.inspect() }), saveKey: SAVE_KEY });
})();
