const express = require('express');
const router = express.Router();
const {
  getAllUsers,
  getPublicProfile,
  updateProfile,
  getMyTracks,
  addProfileComment,
  deleteProfileComment,
  deleteUser,
  getProjectsByArtist,
} = require('../controllers/userController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

// GET /api/users                  → Admin: tüm kullanıcılar
router.get('/', protect, adminOnly, getAllUsers);

// GET /api/users/me/tracks        → Kullanıcının kütüphanesindeki tüm parçalar (Vitrin seçimi için)
router.get('/me/tracks', protect, getMyTracks);

// PUT /api/users/profile          → Kullanıcı kendi profilini günceller
router.put('/profile', protect, updateProfile);

// GET /api/users/:id/public-profile → Halka açık profil detayları & vitrin parçası
router.get('/:id/public-profile', getPublicProfile);

// POST /api/users/:id/comments    → Profile yorum ekle
router.post('/:id/comments', protect, addProfileComment);

// DELETE /api/users/comments/:commentId → Yorum sil
router.delete('/comments/:commentId', protect, deleteProfileComment);

// GET /api/users/:id/projects     → Bir sanatçının tüm projeleri (Public)
router.get('/:id/projects', getProjectsByArtist);

// DELETE /api/users/:id           → Admin: kullanıcı sil
router.delete('/:id', protect, adminOnly, deleteUser);

module.exports = router;

