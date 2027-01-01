const express = require('express');
const router = express.Router();
const GuestTrack = require('../models/GuestTrack');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { deleteUploadedFile, UPLOADS_DIR } = require('../utils/fileCleanup');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_AUDIO_EXTS = new Set(['.mp3', '.wav', '.flac', '.ogg', '.m4a', '.aac']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_AUDIO_EXTS.has(ext) ? ext : '.mp3';
    const rand = Math.round(Math.random() * 1e6);
    cb(null, `guest-${Date.now()}-${rand}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB max
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (ALLOWED_AUDIO_EXTS.has(ext) && (mime.startsWith('audio/') || mime === 'application/octet-stream')) {
      return cb(null, true);
    }
    cb(new Error('Sadece ses dosyaları (.mp3, .wav, .flac, .ogg, .m4a, .aac) yüklenebilir.'));
  },
});

// POST /api/guest/upload — Misafir şarkı yükle
router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    const { guestToken, title } = req.body;
    if (!guestToken || !req.file) {
      return res.status(400).json({ message: 'Token ve ses dosyası gerekli.' });
    }

    const protocol = req.headers['x-forwarded-proto'] || req.protocol;
    const host = req.get('host');
    const audioUrl = `${protocol}://${host}/uploads/${req.file.filename}`;

    const track = await GuestTrack.create({
      guestToken,
      title: title || req.file.originalname,
      audioUrl,
    });
    res.status(201).json(track);
  } catch (error) {
    next(error);
  }
});

// GET /api/guest/:token — Misafirin şarkılarını getir
router.get('/:token', async (req, res) => {
  try {
    const tracks = await GuestTrack.find({ guestToken: req.params.token }).sort({ _id: -1 });
    res.json(tracks);
  } catch {
    res.status(500).json({ message: 'Şarkılar getirilemedi.' });
  }
});

// DELETE /api/guest/:token/:id — Misafir şarkı ve diskteki dosyasını sil
router.delete('/:token/:id', async (req, res) => {
  try {
    const deleted = await GuestTrack.findOneAndDelete({
      _id: req.params.id,
      guestToken: req.params.token,
    });
    if (deleted?.audioUrl) {
      deleteUploadedFile(deleted.audioUrl);
    }
    res.json({ message: 'Silindi.' });
  } catch {
    res.status(500).json({ message: 'Silinemedi.' });
  }
});

module.exports = router;
