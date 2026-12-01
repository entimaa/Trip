const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const uploadDir = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase =
      path
        .basename(file.originalname, ext)
        .replace(/[^a-z0-9-_]+/gi, '-')
        .slice(0, 48) || 'media';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${safeBase}${ext}`);
  }
});

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const videoTypes = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

module.exports = multer({
  storage,
  limits: { fileSize: 60 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname === 'image' && imageTypes.has(file.mimetype)) return cb(null, true);
    if (file.fieldname === 'video' && videoTypes.has(file.mimetype)) return cb(null, true);
    cb(
      new Error(
        file.fieldname === 'video'
          ? 'Tour video must be MP4, WEBM or MOV and no larger than 60 MB'
          : 'Tour cover must be JPG, PNG or WEBP'
      )
    );
  }
});
