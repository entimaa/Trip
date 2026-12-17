// Adds 5 guides and 10 tours that are all WAITING FOR ADMIN APPROVAL.
// Nothing is deleted or changed. Safe to run more than once: existing emails / titles are skipped.
// Usage:  node scripts/seedPendingData.js
const bcrypt = require('bcryptjs');
const { run } = require('./_db');
const User = require('../models/User');
const Tour = require('../models/Tour');
const { todayDateOnly, addDaysDateOnly } = require('../utils/dateOnly');

// Same demo password as the guides in seedSampleData.js.
const GUIDE_PASSWORD = 'Guide123!';

const GUIDES = [
  { name: 'Oliver Bennett', email: 'oliver.guide@tripstep.test', languages: ['English', 'German'], cities: ['London', 'Edinburgh'], specialties: ['History', 'Architecture'], experienceYears: 7, pricePerDay: 175, bio: 'Storyteller guiding small groups through royal London and the old closes of Edinburgh.' },
  { name: 'Beatriz Costa', email: 'beatriz.guide@tripstep.test', languages: ['English', 'Portuguese', 'Spanish'], cities: ['Lisbon', 'Porto'], specialties: ['Food', 'Photography'], experienceYears: 5, pricePerDay: 125, bio: 'Lisbon local who mixes viewpoints, tram rides and the best pastéis de nata in town.' },
  { name: 'Nikos Papadakis', email: 'nikos.guide@tripstep.test', languages: ['English', 'Greek'], cities: ['Athens', 'Santorini'], specialties: ['Ancient history', 'Islands'], experienceYears: 11, pricePerDay: 155, bio: 'History teacher turned guide, at home among Athenian ruins and Cycladic villages.' },
  { name: 'Salma Benali', email: 'salma.guide@tripstep.test', languages: ['English', 'Arabic', 'French'], cities: ['Marrakech', 'Rabat'], specialties: ['Culture', 'Crafts'], experienceYears: 6, pricePerDay: 115, bio: 'Moroccan culture guide with a soft spot for souks, gardens and traditional crafts.' },
  { name: 'Omar Al Mansoori', email: 'omar.guide@tripstep.test', languages: ['English', 'Arabic'], cities: ['Dubai', 'Abu Dhabi'], specialties: ['Desert', 'Modern architecture'], experienceYears: 8, pricePerDay: 190, bio: 'Emirati guide showing both sides of the UAE: record-breaking skylines and quiet dunes.' }
];

const img = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=80`;

const TOURS = [
  { guide: 'oliver.guide@tripstep.test', title: 'Royal London & Thames Walk', city: 'London, United Kingdom', price: 135, durationDays: 1, duration: '1 day', capacity: 15, image: img('photo-1513635269975-59663e0ac1ad'), description: 'From Westminster to Tower Bridge along the Thames, with royal stories and a market lunch.', itinerary: ['Westminster & Big Ben', 'South Bank walk', 'Borough Market lunch', 'Tower Bridge'], meeting: ['Westminster Station', 'Westminster Station, London'] },
  { guide: 'oliver.guide@tripstep.test', title: 'Edinburgh Castle & Old Town', city: 'Edinburgh, United Kingdom', price: 185, durationDays: 2, duration: '2 days / 1 night', capacity: 12, image: img('photo-1506377585622-bedcbb027afc'), description: 'Castle views, hidden closes off the Royal Mile and sunset from Calton Hill.', itinerary: ['Edinburgh Castle', 'Royal Mile & closes', 'Arthur’s Seat walk', 'Calton Hill sunset'], meeting: ['Waverley Station', 'Waverley Station, Edinburgh'] },
  { guide: 'beatriz.guide@tripstep.test', title: 'Lisbon Trams & Viewpoints', city: 'Lisbon, Portugal', price: 90, durationDays: 1, duration: '1 day', capacity: 14, image: img('photo-1585208798174-6cedd86e019a'), description: 'Historic trams, Alfama lanes and fresh pastéis de nata in Belém.', itinerary: ['Praça do Comércio', 'Alfama by tram', 'Belém & pastéis de nata', 'Sunset viewpoint'], meeting: ['Praça do Comércio', 'Praça do Comércio, Lisbon'] },
  { guide: 'beatriz.guide@tripstep.test', title: 'Porto Riverside & Douro Cruise', city: 'Porto, Portugal', price: 165, durationDays: 2, duration: '2 days / 1 night', capacity: 12, image: img('photo-1555881400-74d7acaacd8b'), description: 'Colourful Ribeira, tiled churches and a relaxed boat trip on the Douro.', itinerary: ['Ribeira district', 'São Bento Station tiles', 'Dom Luís I Bridge', 'Douro river cruise'], meeting: ['São Bento Station', 'Praça de Almeida Garrett, Porto'] },
  { guide: 'nikos.guide@tripstep.test', title: 'Athens Acropolis & Plaka', city: 'Athens, Greece', price: 105, durationDays: 1, duration: '1 day', capacity: 16, image: img('photo-1555993539-1732b0258235'), description: 'The Parthenon, the Acropolis Museum and a long Greek lunch in Plaka.', itinerary: ['Acropolis & Parthenon', 'Acropolis Museum', 'Plaka lunch', 'Ancient Agora'], meeting: ['Acropoli Metro', 'Acropoli Metro Station, Athens'] },
  { guide: 'nikos.guide@tripstep.test', title: 'Santorini Sunset Escape', city: 'Santorini, Greece', price: 280, durationDays: 3, duration: '3 days / 2 nights', capacity: 10, image: img('photo-1570077188670-e3a8d69ac5ff'), description: 'Whitewashed villages, the Fira to Oia caldera hike and a famous sunset.', itinerary: ['Fira town', 'Fira to Oia hike', 'Akrotiri ruins', 'Oia sunset'], meeting: ['Fira Bus Station', 'Fira, Santorini'] },
  { guide: 'salma.guide@tripstep.test', title: 'Marrakech Souks & Gardens', city: 'Marrakech, Morocco', price: 85, durationDays: 1, duration: '1 day', capacity: 15, image: img('photo-1597212618440-806262de4f6b'), description: 'Koutoubia, the souks, Bahia Palace and an evening on Jemaa el-Fnaa.', itinerary: ['Koutoubia gardens', 'Bahia Palace', 'Medina souks', 'Jemaa el-Fnaa evening'], meeting: ['Koutoubia Mosque', 'Avenue Mohammed V, Marrakech'] },
  { guide: 'salma.guide@tripstep.test', title: 'Rabat Heritage & Mosaics', city: 'Rabat, Morocco', price: 80, durationDays: 1, duration: '1 day', capacity: 14, image: img('photo-1539020140153-e479b8c22e70'), description: 'Hassan Tower, fine mosaic work and the blue lanes of the Kasbah of the Udayas.', itinerary: ['Hassan Tower', 'Mausoleum of Mohammed V', 'Kasbah of the Udayas', 'Medina crafts'], meeting: ['Rabat Ville Station', 'Avenue Mohammed V, Rabat'] },
  { guide: 'omar.guide@tripstep.test', title: 'Dubai Skyline & Desert Safari', city: 'Dubai, United Arab Emirates', price: 220, durationDays: 2, duration: '2 days / 1 night', capacity: 16, image: img('photo-1512453979798-5ea266f8880c'), description: 'Burj Khalifa and old Dubai on day one, dunes and a desert dinner on day two.', itinerary: ['Burj Khalifa & Dubai Mall', 'Al Fahidi & abra ride', 'Dune drive', 'Desert camp dinner'], meeting: ['Dubai Mall Metro', 'Burj Khalifa/Dubai Mall Metro Station, Dubai'] },
  { guide: 'omar.guide@tripstep.test', title: 'Abu Dhabi Grand Mosque & Louvre', city: 'Abu Dhabi, United Arab Emirates', price: 150, durationDays: 1, duration: '1 day', capacity: 18, image: img('photo-1512632578888-169bbbc64f33'), description: 'Sheikh Zayed Grand Mosque, Louvre Abu Dhabi and an evening on the Corniche.', itinerary: ['Louvre Abu Dhabi', 'Qasr Al Watan', 'Corniche', 'Grand Mosque at dusk'], meeting: ['Louvre Abu Dhabi', 'Saadiyat Island, Abu Dhabi'] }
];

function buildTour({ guide, meeting, ...tour }, guideId, i, today) {
  return {
    ...tour,
    guide: guideId,
    meetingPoint: meeting[1],
    meetingPoints: [{ label: meeting[0], address: meeting[1], travelFromAirportMinutes: 40 }],
    // 8 weekly dates, all inside the 60-day booking window.
    availableDates: Array.from({ length: 8 }, (_, k) => ({ date: addDaysDateOnly(today, 5 + (i % 5) + k * 7), enabled: true })),
    startTime: '09:00',
    availableFrom: '09:00',
    availableUntil: '18:00',
    status: 'active',
    isPublished: true, // becomes visible as soon as the admin approves guide + tour
    approvalStatus: 'pending'
  };
}

async function main() {
  const password = await bcrypt.hash(GUIDE_PASSWORD, 10);
  let guidesAdded = 0, toursAdded = 0;

  for (const g of GUIDES) {
    if (await User.exists({ email: g.email })) continue;
    await User.create({ ...g, password, role: 'guide', isApproved: false, approvalStatus: 'pending', accountStatus: 'active' });
    guidesAdded++;
  }

  const today = todayDateOnly();
  for (let i = 0; i < TOURS.length; i++) {
    const guide = await User.findOne({ email: TOURS[i].guide, role: 'guide' });
    if (!guide || (await Tour.exists({ title: TOURS[i].title, guide: guide._id }))) continue;
    await Tour.create(buildTour(TOURS[i], guide._id, i, today));
    toursAdded++;
  }

  console.log(`\nDONE: added ${guidesAdded} guides and ${toursAdded} tours, all waiting for admin approval.`);
  if (!guidesAdded && !toursAdded) console.log('They were already in the database, so nothing new was added.');
}

if (require.main === module) run(main);
module.exports = { GUIDES, TOURS, buildTour };
