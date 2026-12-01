// Finds images/videos referenced in the database whose file is missing from backend/uploads,
// and can copy them from other project folders (older copies of the project).
//
//   npm run check-uploads
//   npm run check-uploads -- "C:\path\to\old\TripStep\backend\uploads" "D:\another\uploads"
const fs = require('fs');
const path = require('path');
const { run } = require('./_db');

const uploadsDir = path.join(__dirname, '..', 'uploads');
const sources = process.argv.slice(2).filter((dir) => fs.existsSync(dir));

function collect(value, out) {
  if (typeof value === 'string') {
    const match = value.match(/\/uploads\/([^?#]+)/);
    if (match) out.add(path.basename(match[1]));
  } else if (Array.isArray(value)) value.forEach((v) => collect(v, out));
  else if (value && typeof value === 'object' && !(value instanceof Date)) Object.values(value).forEach((v) => collect(v, out));
}

run(async (mongoose) => {
  fs.mkdirSync(uploadsDir, { recursive: true });
  const names = new Set();
  for (const name of ['users', 'tours', 'reviews', 'bookings', 'comments']) {
    const docs = await mongoose.connection.db.collection(name).find({}).toArray();
    docs.forEach((doc) => collect(doc, names));
  }

  let missing = [...names].filter((file) => !fs.existsSync(path.join(uploadsDir, file)));
  console.log(`Files referenced in the database: ${names.size}`);
  console.log(`Missing from backend/uploads:     ${missing.length}`);

  if (missing.length && sources.length) {
    let copied = 0;
    for (const file of missing) {
      const from = sources.map((dir) => path.join(dir, file)).find((p) => fs.existsSync(p));
      if (from) {
        fs.copyFileSync(from, path.join(uploadsDir, file));
        copied += 1;
      }
    }
    console.log(`Copied from other folders:        ${copied}`);
    missing = missing.filter((file) => !fs.existsSync(path.join(uploadsDir, file)));
  }

  if (missing.length) {
    console.log('\nStill missing (the site shows a placeholder image for these; re-upload them from the dashboard):');
    missing.forEach((file) => console.log(`  ${file}`));
  } else {
    console.log('\n✅ Every image and video in the database has its file.');
  }
});
