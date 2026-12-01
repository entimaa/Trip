require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Tour = require('../models/Tour');
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { todayDateOnly, dateKey } = require('../utils/dateOnly');

const TOUR_DATA = [
  {
    title: 'Paris Highlights & Hidden Gems',
    city: 'Paris, France',
    price: 185,
    duration: '5 days / 4 nights',
    durationDays: 5,
    startTime: '09:00',
    capacity: 20,
    meetingPoint: 'Hôtel de Ville, Paris',
    image: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=80',
    description:
      'A polished five-day Paris experience combining iconic landmarks, local neighborhoods, food, culture and relaxed walking routes.',
    itinerary: [
      'Eiffel Tower & Trocadéro',
      'Seine river walk',
      'Louvre Museum',
      'Montmartre & Sacré-Cœur',
      'Latin Quarter & Notre-Dame area'
    ]
  },
  {
    title: 'Rome Ancient City Experience',
    city: 'Rome, Italy',
    price: 165,
    duration: '4 days / 3 nights',
    durationDays: 4,
    startTime: '08:30',
    capacity: 18,
    meetingPoint: 'Piazza Venezia, Rome',
    image: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1200&q=80',
    description:
      'Explore ancient Rome, lively piazzas and authentic neighborhoods through a guide-planned multi-day itinerary.',
    itinerary: [
      'Colosseum & Roman Forum',
      'Trevi Fountain & Spanish Steps',
      'Vatican Museums area',
      'Trastevere food walk'
    ]
  },
  {
    title: 'Barcelona Art, Food & Coast',
    city: 'Barcelona, Spain',
    price: 149,
    duration: '4 days / 3 nights',
    durationDays: 4,
    startTime: '09:30',
    capacity: 20,
    meetingPoint: 'Plaça de Catalunya, Barcelona',
    image: 'https://images.unsplash.com/photo-1583422409516-2895a77efded?auto=format&fit=crop&w=1200&q=80',
    description:
      'A balanced Barcelona itinerary with architecture, markets, coastal views and local food selected by the guide.',
    itinerary: ['Sagrada Família', 'Gothic Quarter', 'La Boqueria market', 'Park Güell & Barceloneta']
  },
  {
    title: 'Amsterdam Canals & Culture',
    city: 'Amsterdam, Netherlands',
    price: 138,
    duration: '3 days / 2 nights',
    durationDays: 3,
    startTime: '09:00',
    capacity: 16,
    meetingPoint: 'Amsterdam Centraal Station',
    image: 'https://images.unsplash.com/photo-1534351590666-13e3e96b5017?auto=format&fit=crop&w=1200&q=80',
    description:
      'Three easy-paced days through canals, museums, neighborhoods and local culture with a structured guide itinerary.',
    itinerary: ['Canal district walk', 'Museum Quarter', 'Jordaan neighborhood', 'Local market & canal experience']
  }
];

function plusDays(base, amount) {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + amount);
  return d;
}

async function ensureGuide() {
  let guide = await User.findOne({ role: 'guide', isApproved: true, approvalStatus: 'approved' });
  if (guide) return guide;
  const password = await bcrypt.hash('Guide123!', 10);
  guide = await User.create({
    name: 'Demo Guide',
    email: 'guide.demo@tripstep.test',
    password,
    role: 'guide',
    isApproved: true,
    approvalStatus: 'approved',
    languages: ['English', 'French'],
    cities: ['Paris', 'Rome', 'Barcelona', 'Amsterdam'],
    bio: 'Professional demo guide account for the graduation project.',
    experienceYears: 6,
    pricePerDay: 160
  });
  return guide;
}

async function ensureTourists() {
  const tourists = [];
  const password = await bcrypt.hash('Tourist123!', 10);
  const names = [
    'Maya Cohen',
    'Daniel Levi',
    'Sofia Martin',
    'Adam Brown',
    'Lina Haddad',
    'Noah Wilson',
    'Emma Davis',
    'Omar Saleh'
  ];
  for (let i = 0; i < names.length; i++) {
    const email = `tourist${i + 1}.demo@tripstep.test`;
    let user = await User.findOne({ email });
    if (!user)
      user = await User.create({
        name: names[i],
        email,
        password,
        role: 'tourist',
        isApproved: true,
        approvalStatus: 'approved'
      });
    tourists.push(user);
  }
  const existing = await User.findOne({ role: 'tourist', email: { $not: /\.demo@tripstep\.test$/ } });
  if (existing) tourists[0] = existing;
  return tourists;
}

async function main() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing in backend/.env');
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  const [guide, tourists] = await Promise.all([ensureGuide(), ensureTourists()]);

  // Requested clean demo reset: remove old trip-related data, while preserving account records.
  await Promise.all([Booking.deleteMany({}), Review.deleteMany({}), Notification.deleteMany({}), Tour.deleteMany({})]);

  const today = todayDateOnly();
  const tours = [];
  for (let i = 0; i < TOUR_DATA.length; i++) {
    const openDates = Array.from({ length: 8 }, (_, index) => ({
      date: plusDays(today, 4 + i + index * 6),
      enabled: true
    }));
    tours.push(
      await Tour.create({
        ...TOUR_DATA[i],
        availableDates: openDates,
        guide: guide._id,
        status: 'active',
        isPublished: true,
        approvalStatus: 'approved'
      })
    );
  }

  // Demo bookings follow the exclusive-departure rule: only one booking record
  // is generated per tour/date. Locked statuses are used only on the first tour,
  // whose dates are spaced far enough apart to avoid guide schedule overlaps.
  const lockedDemoStatuses = [
    'pending',
    'accepted',
    'confirmed',
    'pending',
    'preparing',
    'pending',
    'confirmed',
    'pending'
  ];
  const bookings = [];
  let serial = 1;
  for (let ti = 0; ti < tours.length; ti++) {
    const tour = tours[ti];
    for (let di = 0; di < tour.availableDates.length; di++) {
      const startDate = new Date(tour.availableDates[di].date);
      const endDate = plusDays(startDate, tour.durationDays - 1);
      const tourist = tourists[(ti * 3 + di) % tourists.length];
      const travelers = 1 + ((ti + di) % 3);
      const status =
        ti === 0 ? lockedDemoStatuses[di % lockedDemoStatuses.length] : di % 3 === 0 ? 'pending' : 'rejected';
      const paid = ['confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'].includes(status);
      const locked = ['accepted', 'confirmed', 'preparing', 'guide_waiting', 'in_progress', 'completed'].includes(
        status
      );
      bookings.push({
        tourist: tourist._id,
        guide: guide._id,
        tour: tour._id,
        startDate,
        endDate,
        startTime: tour.startTime,
        travelers,
        meetingPoint: tour.meetingPoint,
        route: tour.itinerary,
        totalPrice: tour.price * travelers,
        ticketNumber: `TS-${new Date().getFullYear()}-D${String(serial).padStart(4, '0')}`,
        paymentType: 'demo',
        paymentStatus: paid ? 'demo_paid' : 'pending',
        status,
        cardLast4: paid ? '4242' : '',
        dateLocked: locked,
        paymentExpiresAt: status === 'accepted' ? new Date(Date.now() + 24 * 60 * 60 * 1000) : undefined
      });
      serial++;
    }
  }
  await Booking.insertMany(bookings);

  console.log(`Demo data reset complete.`);
  console.log(`Guide: ${guide.email}`);
  console.log(`Created ${tours.length} new tours and ${bookings.length} new booking tickets.`);
  console.log(`Open dates start from ${dateKey(tours[0].availableDates[0].date)} and stay inside the next 60 days.`);
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error('Demo reset failed:', error.message);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
