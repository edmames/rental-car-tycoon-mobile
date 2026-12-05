'use strict';

// Frozen from the shipped 18c891c engine: accepted premium trip, DP and debt
// repayment already booked. Its late return will cross the day boundary.
module.exports = () => ({
  version: 4, cash: 1385000, rating: 4.8, debt: 85000, day: 3, elapsed: 171.5,
  dayRevenue: 150000, dayExpenses: 15000, totalRevenue: 150000, totalTrips: 4, missed: 0,
  nextCarId: 6, nextBookingId: 5, nextLedgerId: 4, spawnIn: 59.5, tutorialDone: true,
  zones: { wash: true, fuel: true, service: false, expansion: false, premium: false },
  upgrades: { cleaner: 0, mechanic: 0, ads: 0 },
  cars: [
    { id: 1, model: 'Brio', type: 'city', plate: 'B 1457 RDA', clean: 100, fuel: 100, condition: 100, status: 'rented', needsInspection: false, timer: 27.5, duration: 28,
      rental: { id: 4, name: 'Dimas Pratama', payout: 600000, hours: 4, persona: 'school', orderType: 'premium', documents: { identity: 'RDA-1004', contract: 'RDA-1004' }, contract: { phone: '08xx-0000-0004', destination: 'Wisata kebun raya', route: 'out-of-town', schedule: 'tight', contact: 'confirmed', downPayment: 150000, reviewed: true }, prime: true, acceptedDay: 3, riskConfirmed: true, payment: { dpReceived: 150000, balanceDue: 450000 }, outcome: { kind: 'late', delay: 12, recoveryCost: 75000, wear: { clean: 38, fuel: 18, condition: 10 } } }, care: null, lastReport: null },
    { id: 2, model: 'Avanza', type: 'mpv', plate: 'B 1630 RDA', clean: 100, fuel: 100, condition: 100, status: 'idle', needsInspection: false, timer: 0, duration: 0, rental: null, care: null, lastReport: null },
    { id: 3, model: 'Calya', type: 'city', plate: 'B 1803 RDA', clean: 43, fuel: 28, condition: 78, status: 'idle', needsInspection: true, timer: 0, duration: 0, rental: null, care: null, lastReport: 'Kembali dari bandara' },
    { id: 4, model: 'Sigra', type: 'city', plate: 'B 1976 RDA', clean: 88, fuel: 18, condition: 92, status: 'idle', needsInspection: true, timer: 0, duration: 0, rental: null, care: null, lastReport: 'Kembali dari antar sekolah' },
    { id: 5, model: 'Innova', type: 'mpv', plate: 'B 2149 RDA', clean: 100, fuel: 100, condition: 100, status: 'idle', needsInspection: false, timer: 0, duration: 0, rental: null, care: null, lastReport: null }
  ],
  requests: [],
  ledger: [
    { id: 3, amount: -15000, label: 'Cicilan dana darurat', kind: 'repayment', day: 3, time: '19.24', bookingId: 4 },
    { id: 2, amount: 150000, label: 'DP Brio · BK-4', kind: 'down-payment', day: 3, time: '19.24', bookingId: 4 },
    { id: 1, amount: 1250000, label: 'Modal awal', kind: 'capital', day: 1, time: '08.00' }
  ]
});
