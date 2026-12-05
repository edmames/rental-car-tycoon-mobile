'use strict';

// Frozen from 9a430e9: complete BK-4, then accept BK-5 with its DP already paid.
// Reuse only the frozen V4 vehicle shells, never the current engine or defaults.
module.exports = () => {
  const s = require('./save-v4.cjs')();
  Object.assign(s, { version: 5, cash: 1805000, rating: 4.835, debt: 30000, day: 4, elapsed: 19, dayRevenue: 550000, dayExpenses: 130000, totalRevenue: 700000, totalTrips: 5, nextBookingId: 6, nextLedgerId: 9, spawnIn: 32 });
  Object.assign(s.cars[0], { clean: 62, fuel: 82, condition: 90, status: 'idle', needsInspection: true, timer: 0, duration: 0, rental: null, lastReport: 'Kembali terlambat · pemulihan Rp75.000. Cek bodi, kabin, dan BBM.' });
  Object.assign(s.cars[1], { status: 'rented', timer: 16, duration: 16, rental: {
    id: 5, name: 'Putri Maharani', payout: 400000, hours: 4, persona: 'school', orderType: 'premium',
    documents: { identity: 'RDA-1005', contract: 'RDA-1005' },
    contract: { phone: '08xx-0000-0005', destination: 'Penjemputan di bandara', route: 'local', schedule: 'flexible', contact: 'confirmed', downPayment: 100000, reviewed: true },
    prime: true, acceptedDay: 4, riskConfirmed: false, payment: { dpReceived: 100000, balanceDue: 300000, installmentsPaid: 10000, installmentsKnown: true },
    outcome: { kind: 'normal', delay: 0, recoveryCost: 0, wear: { clean: 38, fuel: 18, condition: 10 } }
  } });
  s.ledger.unshift(
    { id: 8, amount: -10000, label: 'Cicilan dana darurat', kind: 'repayment', day: 4, time: '09.16', bookingId: 5 },
    { id: 7, amount: 100000, label: 'DP Avanza · BK-5', kind: 'down-payment', day: 4, time: '09.16', bookingId: 5 },
    { id: 6, amount: -75000, label: 'Pemulihan terlambat · BK-4', kind: 'recovery', day: 4, time: '09.16', bookingId: 4 },
    { id: 5, amount: -45000, label: 'Cicilan dana darurat', kind: 'repayment', day: 4, time: '09.16', bookingId: 4 },
    { id: 4, amount: 450000, label: 'Pelunasan Brio · BK-4', kind: 'rental', day: 4, time: '09.16', bookingId: 4 }
  );
  s.tripHistory = [{ bookingId: 4, completedDay: 4, model: 'Brio', plate: 'B 1457 RDA', name: 'Dimas Pratama', outcome: 'late', totalFare: 600000, downPayment: 150000, settlement: 450000, recoveryCost: 75000, installmentsPaid: 60000, installmentsKnown: true }];
  return s;
};
