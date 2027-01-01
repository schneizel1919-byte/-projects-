const express = require('express');
const router = express.Router();
const {
  getTracksByProject,
  getTrackById,
  createTrack,
  updateTrack,
  deleteTrack,
  addTrackNote,
  deleteTrackNote,
} = require('../controllers/trackController');
const { protect } = require('../middleware/authMiddleware');

// GET /api/tracks/project/:projectId → Projeye ait track'ler (Public)
router.get('/project/:projectId', getTracksByProject);

// Zaman damgalı stüdyo notları (Waveform pins)
router.post('/:id/notes', protect, addTrackNote);
router.delete('/:id/notes/:noteId', protect, deleteTrackNote);

// GET    /api/tracks/:id → Tek track (Public)
// PUT    /api/tracks/:id → Track düzenle (Private)
// DELETE /api/tracks/:id → Track sil (Private)
router.route('/:id').get(getTrackById).put(protect, updateTrack).delete(protect, deleteTrack);

// POST /api/tracks → Track oluştur (Private)
router.post('/', protect, createTrack);

module.exports = router;
