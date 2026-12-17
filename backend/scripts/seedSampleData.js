// Adds sample guides, tourists and tours WITHOUT deleting anything.
// Safe to run more than once: existing emails / tour titles are skipped.
// Usage:  npm run seed:sample
const bcrypt = require('bcryptjs');
const { run } = require('./_db');
const User = require('../models/User');
const Tour = require('../models/Tour');
const { todayDateOnly } = require('../utils/dateOnly');

const GUIDE_PASSWORD = 'Guide123!';
const TOURIST_PASSWORD = 'Tourist123!';

// approvalStatus 'pending' = registered as a guide and waiting for the admin to approve.
const GUIDES = [
  { name: 'Lucas Moreau', email: 'lucas.guide@tripstep.test', status: 'approved', languages: ['English', 'French'], cities: ['Paris', 'Lyon'], specialties: ['History', 'Food'], experienceYears: 8, pricePerDay: 170, bio: 'Paris-born guide who loves hidden courtyards, bakeries and the stories behind famous landmarks.' },
  { name: 'Giulia Romano', email: 'giulia.guide@tripstep.test', status: 'approved', languages: ['English', 'Italian', 'Spanish'], cities: ['Rome', 'Florence'], specialties: ['Ancient history', 'Art'], experienceYears: 10, pricePerDay: 160, bio: 'Archaeology graduate guiding small groups through ancient Rome and Renaissance Florence.' },
  { name: 'Carlos Ruiz', email: 'carlos.guide@tripstep.test', status: 'approved', languages: ['English', 'Spanish'], cities: ['Barcelona', 'Madrid'], specialties: ['Architecture', 'Tapas'], experienceYears: 6, pricePerDay: 140, bio: 'Gaudí fan and tapas expert showing the real Barcelona beyond the crowds.' },
  { name: 'Aylin Demir', email: 'aylin.guide@tripstep.test', status: 'approved', languages: ['English', 'Turkish', 'Arabic'], cities: ['Istanbul', 'Cappadocia'], specialties: ['Culture', 'Bazaars'], experienceYears: 7, pricePerDay: 120, bio: 'Istanbul local connecting two continents through markets, mosques and Bosphorus views.' },
  { name: 'Yusuf Haddad', email: 'yusuf.guide@tripstep.test', status: 'approved', languages: ['English', 'Arabic'], cities: ['Amman', 'Petra', 'Wadi Rum'], specialties: ['Desert', 'Hiking'], experienceYears: 9, pricePerDay: 130, bio: 'Desert and hiking guide for Petra, Wadi Rum and the Dead Sea.' },
  { name: 'Hana Sato', email: 'hana.guide@tripstep.test', status: 'approved', languages: ['English', 'Japanese'], cities: ['Tokyo', 'Kyoto'], specialties: ['Temples', 'Food'], experienceYears: 5, pricePerDay: 180, bio: 'Tokyo food lover and Kyoto temple guide for first-time visitors to Japan.' },
  { name: 'Erik Lindqvist', email: 'erik.guide@tripstep.test', status: 'pending', languages: ['English', 'Swedish'], cities: ['Stockholm'], specialties: ['Islands', 'Design'], experienceYears: 3, pricePerDay: 150, bio: 'New guide applying to lead archipelago and design tours in Stockholm.' },
  { name: 'Nour Khalil', email: 'nour.guide@tripstep.test', status: 'pending', languages: ['English', 'Arabic', 'French'], cities: ['Cairo', 'Luxor'], specialties: ['Egyptology'], experienceYears: 4, pricePerDay: 110, bio: 'Egyptology graduate applying to guide pyramids and Nile tours.' }
];

const TOURISTS = [
  ['Sara Ahmad', 'sara.tourist@tripstep.test'],
  ['Michael Green', 'michael.tourist@tripstep.test'],
  ['Layla Nasser', 'layla.tourist@tripstep.test'],
  ['James Carter', 'james.tourist@tripstep.test'],
  ['Mira Khoury', 'mira.tourist@tripstep.test'],
  ['Tom Becker', 'tom.tourist@tripstep.test']
];

const img = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=80`;

const TOURS = [
  { guide: 'lucas.guide@tripstep.test', title: 'Paris Food & Montmartre Walk', city: 'Paris, France', price: 95, durationDays: 1, duration: '1 day', capacity: 12, image: img('photo-1502602898657-3e91760cbb34'), description: 'A full day tasting cheese, pastries and wine while exploring the artistic streets of Montmartre.', itinerary: ['Bakery breakfast', 'Montmartre & Sacré-Cœur', 'Cheese & wine tasting', 'Seine sunset walk'], meeting: ['Abbesses Metro', 'Place des Abbesses, Paris'] },
  { guide: 'lucas.guide@tripstep.test', title: 'Lyon Gastronomy Weekend', city: 'Lyon, France', price: 210, durationDays: 2, duration: '2 days / 1 night', capacity: 10, image: img('photo-1524396309943-e03f5249f002'), description: 'Two days in France’s food capital: traditional bouchons, covered markets and the old town traboules.', itinerary: ['Vieux Lyon & traboules', 'Les Halles Paul Bocuse', 'Bouchon dinner', 'Fourvière hill'], meeting: ['Lyon Part-Dieu', 'Gare Part-Dieu, Lyon'] },
  { guide: 'giulia.guide@tripstep.test', title: 'Colosseum & Ancient Rome', city: 'Rome, Italy', price: 120, durationDays: 1, duration: '1 day', capacity: 15, image: img('photo-1552832230-c0197dd311b5'), description: 'Walk through 2,000 years of history at the Colosseum, Roman Forum and Palatine Hill.', itinerary: ['Colosseum', 'Roman Forum', 'Palatine Hill', 'Capitoline viewpoint'], meeting: ['Colosseo Metro', 'Piazza del Colosseo, Rome'] },
  { guide: 'giulia.guide@tripstep.test', title: 'Florence Renaissance Art Tour', city: 'Florence, Italy', price: 175, durationDays: 2, duration: '2 days / 1 night', capacity: 12, image: img('photo-1543429258-c5ca3e4f9f51'), description: 'Uffizi masterpieces, the Duomo and Michelangelo’s David with an art-history specialist.', itinerary: ['Duomo & Baptistery', 'Uffizi Gallery', 'Accademia (David)', 'Ponte Vecchio & Oltrarno'], meeting: ['Santa Maria Novella', 'Piazza della Stazione, Florence'] },
  { guide: 'carlos.guide@tripstep.test', title: 'Gaudí & Gothic Barcelona', city: 'Barcelona, Spain', price: 110, durationDays: 1, duration: '1 day', capacity: 16, image: img('photo-1583422409516-2895a77efded'), description: 'Sagrada Família, Casa Batlló and the medieval Gothic Quarter in one well-paced day.', itinerary: ['Sagrada Família', 'Passeig de Gràcia', 'Gothic Quarter', 'Tapas evening'], meeting: ['Plaça de Catalunya', 'Plaça de Catalunya, Barcelona'] },
  { guide: 'carlos.guide@tripstep.test', title: 'Madrid Royal & Tapas Trail', city: 'Madrid, Spain', price: 98, durationDays: 1, duration: '1 day', capacity: 14, image: img('photo-1539037116277-4db20889f2d4'), description: 'Royal Palace, Plaza Mayor and a tapas crawl through La Latina.', itinerary: ['Royal Palace', 'Plaza Mayor', 'Mercado de San Miguel', 'La Latina tapas'], meeting: ['Puerta del Sol', 'Puerta del Sol, Madrid'] },
  { guide: 'aylin.guide@tripstep.test', title: 'Istanbul Two Continents', city: 'Istanbul, Turkey', price: 140, durationDays: 2, duration: '2 days / 1 night', capacity: 18, image: img('photo-1524231757912-21f4fe3a7200'), description: 'Hagia Sophia, the Grand Bazaar and a Bosphorus cruise between Europe and Asia.', itinerary: ['Hagia Sophia & Blue Mosque', 'Grand Bazaar', 'Spice Market', 'Bosphorus cruise'], meeting: ['Sultanahmet Square', 'Sultanahmet, Istanbul'] },
  { guide: 'aylin.guide@tripstep.test', title: 'Cappadocia Valleys & Balloons', city: 'Cappadocia, Turkey', price: 260, durationDays: 3, duration: '3 days / 2 nights', capacity: 10, image: img('photo-1641128324972-af3212f0f6bd'), description: 'Sunrise balloon views, cave churches and hikes through fairy-chimney valleys.', itinerary: ['Göreme Open Air Museum', 'Love Valley hike', 'Underground city', 'Sunrise balloon viewpoint'], meeting: ['Göreme bus station', 'Göreme, Nevşehir'] },
  { guide: 'yusuf.guide@tripstep.test', title: 'Petra & Wadi Rum Adventure', city: 'Petra, Jordan', price: 240, durationDays: 3, duration: '3 days / 2 nights', capacity: 12, image: img('photo-1579606032821-4e6161c81bd3'), description: 'The Siq, the Treasury and the Monastery, then a night under the stars in Wadi Rum.', itinerary: ['The Siq & Treasury', 'Monastery hike', 'Wadi Rum jeep tour', 'Desert camp night'], meeting: ['Petra Visitor Center', 'Wadi Musa, Petra'] },
  { guide: 'yusuf.guide@tripstep.test', title: 'Amman City & Dead Sea', city: 'Amman, Jordan', price: 115, durationDays: 1, duration: '1 day', capacity: 15, image: img('photo-1580834341580-8c17a3a630ca'), description: 'Amman Citadel and Roman Theatre in the morning, floating in the Dead Sea in the afternoon.', itinerary: ['Amman Citadel', 'Roman Theatre', 'Rainbow Street lunch', 'Dead Sea beach'], meeting: ['Roman Theatre', 'Downtown Amman'] },
  { guide: 'hana.guide@tripstep.test', title: 'Tokyo Neon & Street Food', city: 'Tokyo, Japan', price: 130, durationDays: 1, duration: '1 day', capacity: 10, image: img('photo-1540959733332-eab4deabeeaf'), description: 'Shibuya crossing, Asakusa temples and an evening of izakaya street food.', itinerary: ['Senso-ji Asakusa', 'Harajuku', 'Shibuya crossing', 'Shinjuku izakaya alley'], meeting: ['Asakusa Station', 'Asakusa, Tokyo'] },
  { guide: 'hana.guide@tripstep.test', title: 'Kyoto Temples & Tea Ceremony', city: 'Kyoto, Japan', price: 190, durationDays: 2, duration: '2 days / 1 night', capacity: 8, image: img('photo-1493976040374-85c8e12f0c0e'), description: 'Fushimi Inari gates, Kinkaku-ji and a traditional tea ceremony in Gion.', itinerary: ['Fushimi Inari', 'Kinkaku-ji', 'Arashiyama bamboo grove', 'Gion tea ceremony'], meeting: ['Kyoto Station', 'Kyoto Station, Kyoto'] }
];

// Profile picture with the guide's initials (self-contained, no external image needed).
const AVATAR_COLORS = ['#0f766e', '#1d4ed8', '#b45309', '#be123c', '#6d28d9', '#047857', '#c2410c', '#0369a1'];
function avatarFor(name, index) {
  const initials = name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const color = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect width="400" height="400" fill="${color}"/><text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="Arial, sans-serif" font-size="160" font-weight="700" fill="#ffffff">${initials}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

function plusDays(base, amount) {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + amount);
  return d;
}

run(async () => {
  const guidePass = await bcrypt.hash(GUIDE_PASSWORD, 10);
  const touristPass = await bcrypt.hash(TOURIST_PASSWORD, 10);
  let guidesAdded = 0, touristsAdded = 0, toursAdded = 0;

  let photosAdded = 0;
  for (const [index, g] of GUIDES.entries()) {
    const image = avatarFor(g.name, index);
    const existing = await User.findOne({ email: g.email });
    if (existing) {
      // Guides added by an earlier run had no photo: give them one (keeps any photo set since).
      if (!existing.image) {
        existing.image = image;
        await existing.save();
        photosAdded++;
      }
      continue;
    }
    const { status, ...profile } = g;
    await User.create({
      ...profile,
      image,
      password: guidePass,
      role: 'guide',
      isApproved: status === 'approved',
      approvalStatus: status,
      accountStatus: 'active',
      rating: 0,
      reviewCount: 0
    });
    guidesAdded++;
  }

  for (const [name, email] of TOURISTS) {
    if (await User.exists({ email })) continue;
    await User.create({ name, email, password: touristPass, role: 'tourist', isApproved: true, approvalStatus: 'approved' });
    touristsAdded++;
  }

  const today = todayDateOnly();
  for (let i = 0; i < TOURS.length; i++) {
    const { guide: guideEmail, meeting, ...t } = TOURS[i];
    const guide = await User.findOne({ email: guideEmail });
    if (!guide || (await Tour.exists({ title: t.title, guide: guide._id }))) continue;
    await Tour.create({
      ...t,
      guide: guide._id,
      meetingPoint: meeting[1],
      meetingPoints: [{ label: meeting[0], address: meeting[1], travelFromAirportMinutes: 40 }],
      availableDates: Array.from({ length: 8 }, (_, k) => ({ date: plusDays(today, 3 + (i % 4) + k * 7), enabled: true })),
      startTime: '09:00',
      availableFrom: '09:00',
      availableUntil: '18:00',
      status: 'active',
      isPublished: true,
      approvalStatus: 'approved'
    });
    toursAdded++;
  }

  console.log(`✅ Added ${guidesAdded} guides (${photosAdded} existing guides got a photo), ${touristsAdded} tourists, ${toursAdded} tours (nothing was deleted).`);
  console.log(`   Guides password: ${GUIDE_PASSWORD}   Tourists password: ${TOURIST_PASSWORD}`);
  console.log('   Pending guides waiting for admin approval: erik.guide@tripstep.test, nour.guide@tripstep.test');
});
