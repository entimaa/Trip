// Unit tests — no database needed.  Run: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { passwordProblem, isValidEmail, normalizeEmail, cleanList } = require('../utils/validators');
const { touristCancellationPolicy, guideCancellationPolicy } = require('../utils/cancellationPolicy');
const { parseDateOnly, dateKey } = require('../utils/dateOnly');

const inHours = (h) => new Date(Date.now() + h * 3600000);

test('password policy accepts strong passwords and rejects weak ones', () => {
  assert.equal(passwordProblem('Travel2026'), null);
  assert.match(passwordProblem('short1'), /8 characters/);
  assert.match(passwordProblem('onlyletters'), /letter and one number/);
  assert.match(passwordProblem('12345678'), /letter and one number/);
});

test('email helpers normalise and validate', () => {
  assert.equal(normalizeEmail('  Sara@Example.COM '), 'sara@example.com');
  assert.ok(isValidEmail('sara@example.com'));
  assert.ok(!isValidEmail('sara@'));
});

test('cleanList trims, removes duplicates and limits size', () => {
  assert.deepEqual(cleanList(' English, Arabic ,English,, '), ['English', 'Arabic']);
  assert.equal(
    cleanList(
      Array.from({ length: 50 }, (_, i) => `x${i}`),
      5
    ).length,
    5
  );
});

test('tourist cancellation refund depends on notice period', () => {
  assert.equal(touristCancellationPolicy(inHours(100), 200).refundAmount, 200);
  assert.equal(touristCancellationPolicy(inHours(60), 200).refundAmount, 160);
  assert.equal(touristCancellationPolicy(inHours(30), 200).refundAmount, 100);
  assert.equal(touristCancellationPolicy(inHours(5), 200).refundAmount, 0);
});

test('guide cancellation penalty grows when the trip is close', () => {
  assert.equal(guideCancellationPolicy(inHours(100), 200).penaltyAmount, 0);
  assert.equal(guideCancellationPolicy(inHours(48), 200).penaltyAmount, 20);
  assert.equal(guideCancellationPolicy(inHours(12), 200).penaltyAmount, 30);
  assert.equal(guideCancellationPolicy(inHours(2), 200).penaltyAmount, 50);
});

test('date-only parsing rejects impossible dates', () => {
  assert.equal(dateKey(parseDateOnly('2026-03-15')), '2026-03-15');
  assert.equal(parseDateOnly('2026-02-30'), null);
  assert.equal(parseDateOnly('not-a-date'), null);
});

// ---------------------------------------------------------------- pricing
const { calculatePrice, cleanTiers, DEFAULT_GROUP } = require('../utils/pricing');

test('group discount uses the best tier reached', () => {
  const q = calculatePrice({ unitPrice: 100, travelers: 6, tourId: 't1', group: DEFAULT_GROUP });
  assert.equal(q.subtotal, 600);
  assert.equal(q.groupPercent, 10);
  assert.equal(q.total, 540);
  assert.deepEqual(q.nextTier, { minTravelers: 10, percent: 15, travelersToAdd: 4 });
});

test('no group discount for small groups, hint shows the next tier', () => {
  const q = calculatePrice({ unitPrice: 80, travelers: 2, tourId: 't1', group: DEFAULT_GROUP });
  assert.equal(q.total, 160);
  assert.equal(q.nextTier.travelersToAdd, 2);
});

test('campaign applies after the group discount and only to its tours', () => {
  const campaigns = [
    { _id: 'c1', title: 'Summer', percent: 20, scope: 'tours', tours: ['t9'] },
    { _id: 'c2', title: 'All tours', percent: 10, scope: 'all', tours: [] }
  ];
  const other = calculatePrice({ unitPrice: 100, travelers: 4, tourId: 't1', group: DEFAULT_GROUP, campaigns });
  assert.equal(other.promoTitle, 'All tours');
  assert.equal(other.total, 342); // 400 - 5% = 380, then -10% = 342
  const selected = calculatePrice({ unitPrice: 100, travelers: 4, tourId: 't9', group: DEFAULT_GROUP, campaigns });
  assert.equal(selected.promoTitle, 'Summer');
  assert.equal(selected.total, 304);
});

test('combined discount is capped at 60 %', () => {
  const q = calculatePrice({
    unitPrice: 100,
    travelers: 10,
    tourId: 't1',
    group: DEFAULT_GROUP,
    campaigns: [{ title: 'Huge', percent: 90, scope: 'all' }]
  });
  assert.equal(q.discountTotal, 600);
  assert.equal(q.total, 400);
});

test('tier cleaning removes invalid rows and sorts', () => {
  assert.deepEqual(
    cleanTiers([
      { minTravelers: 6, percent: 10 },
      { minTravelers: 1, percent: 5 },
      { minTravelers: 3, percent: 80 },
      { minTravelers: 4, percent: 5 }
    ]),
    [
      { minTravelers: 4, percent: 5 },
      { minTravelers: 6, percent: 10 }
    ]
  );
});

// ---------------------------------------------------------------- campaign windows
const { currentWindow, nextWindow } = require('../utils/pricing');
const utc = (s) => new Date(`${s}T12:00:00Z`);

test('one-time campaign runs only inside its dates', () => {
  const c = { active: true, recurrence: 'none', startsAt: utc('2026-12-01'), endsAt: utc('2026-12-10') };
  assert.ok(currentWindow(c, utc('2026-12-05')));
  assert.equal(currentWindow(c, utc('2026-12-11')), null);
  assert.equal(currentWindow({ ...c, active: false }, utc('2026-12-05')), null);
});

test('monthly campaign repeats on the chosen days of every month', () => {
  const c = {
    active: true,
    recurrence: 'monthly',
    monthDayFrom: 1,
    monthDayTo: 7,
    startsAt: utc('2026-01-01'),
    endsAt: utc('2026-12-31')
  };
  assert.ok(currentWindow(c, utc('2026-03-03')));
  assert.equal(currentWindow(c, utc('2026-03-15')), null);
  const w = currentWindow(c, utc('2026-07-07'));
  assert.equal(w.start.toISOString().slice(0, 10), '2026-07-01');
  assert.equal(w.end.toISOString().slice(0, 10), '2026-07-07');
  assert.equal(nextWindow(c, utc('2026-03-15')).start.toISOString().slice(0, 10), '2026-04-01');
});

test('monthly window is clamped to short months', () => {
  const c = {
    active: true,
    recurrence: 'monthly',
    monthDayFrom: 25,
    monthDayTo: 31,
    startsAt: utc('2026-01-01'),
    endsAt: utc('2026-12-31')
  };
  const w = currentWindow(c, utc('2026-02-27'));
  assert.equal(w.end.toISOString().slice(0, 10), '2026-02-28');
});
