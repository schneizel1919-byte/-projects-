const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set([
  '.mp3', '.wav', '.flac', '.ogg', '.m4a', '.aac',
  '.jpg', '.jpeg', '.png', '.webp',
]);

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadDir);
  },
  filename(req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    const prefix = file.mimetype?.startsWith('image/') ? 'img' : 'audio';
    const rand = Math.round(Math.random() * 1e6);
    cb(null, `${prefix}-${Date.now()}-${rand}${ext}`);
  },
});

function checkFileType(file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();
  const isValidExt = ALLOWED_EXTENSIONS.has(ext);
  const isValidMime = mime.startsWith('audio/') || mime.startsWith('image/') || mime === 'application/octet-stream';

  if (isValidExt && isValidMime) {
    return cb(null, true);
  }
  cb(new Error('Desteklenmeyen dosya formatı! Ses (mp3, wav, flac, ogg, m4a, aac) veya görsel (jpg, png, webp) yükleyebilirsiniz.'));
}

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB max
  fileFilter(req, file, cb) {
    checkFileType(file, cb);
  },
});

// @route   POST /api/upload
// @desc    Yerel dosya yükle ve URL'sini dön
// @access  Private
router.post('/', protect, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Lütfen bir dosya seçin' });
  }

  const protocol = req.headers['x-forwarded-proto'] || req.protocol;
  const host = req.get('host');
  const fullUrl = `${protocol}://${host}/uploads/${req.file.filename}`;

  res.json({ url: fullUrl });
});

module.exports = router;
