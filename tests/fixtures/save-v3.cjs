'use strict';

// Live 89abdbb schema: an outstanding fare, paid care and unchecked documents.
module.exports = () => ({
  version: 3, cash: 1845000, rating: 4.82, debt: 125000, day: 3, elapsed: 178.5,
  dayRevenue: 210000, dayExpenses: 25000, totalRevenue: 640000, totalTrips: 4, missed: 1,
  nextCarId: 4, nextBookingId: 4, nextLedgerId: 4, spawnIn: 60, tutorialDone: true,
  zones: { wash: true, fuel: true, service: true, expansion: false, premium: false },
  upgrades: { cleaner: 0, mechanic: 0, ads: 1 },
  cars: [
    { id: 1, model: 'Brio', type: 'city', plate: 'B 1457 RDA', clean: 100, fuel: 100, condition: 100, status: 'rented', needsInspection: false, timer: 7.5, duration: 16, rental: { name: 'Nadia Prameswari', payout: 185000, hours: 4, persona: 'school', prime: true }, care: null, lastReport: null },
    { id: 2, model: 'Avanza', type: 'mpv', plate: 'B 1630 RDA', clean: 35, fuel: 80, condition: 90, status: 'care', needsInspection: false, timer: 3, duration: 5, rental: null, care: { action: 'wash', phase: 'working', automatic: false }, lastReport: null },
    { id: 3, model: 'Innova', type: 'mpv', plate: 'B 1803 RDA', clean: 70, fuel: 50, condition: 80, status: 'idle', needsInspection: true, timer: 0, duration: 0, rental: null, care: null, lastReport: 'Kembali dari bandara' }
  ],
  requests: [
    { id: 2, persona: 'mudik', name: 'Bima Saputra', hours: 6, payout: 412500, patience: 66, maxPatience: 85, verification: 'verified', documents: { identity: 'RDA-1002', contract: 'RDA-1002' } },
    { id: 3, persona: 'scammer', name: 'Rani Kusuma', hours: 4, payout: 185000, patience: 64, maxPatience: 85, verification: 'pending', documents: { identity: 'RDA-1003', contract: 'RDA-2081' } }
  ],
  ledger: [
    { id: 3, amount: -25000, label: 'Cuci · B 1630 RDA', kind: 'care', day: 3, time: '19.40' },
    { id: 2, amount: 210000, label: 'Sewa Brio · Nadia Prameswari', kind: 'rental', day: 3, time: '11.30' },
    { id: 1, amount: 1250000, label: 'Modal awal', kind: 'capital', day: 1, time: '08.00' }
  ]
});
