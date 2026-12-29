const User = require('../models/User');
const Project = require('../models/Project');
const Track = require('../models/Track');
const ProfileComment = require('../models/ProfileComment');

// @desc    Tüm kullanıcıları getir (Admin)
// @route   GET /api/users
// @access  Private/Admin
const getAllUsers = async (req, res, next) => {
  try {
    const users = await User.find({}).select('-password');
    res.json(users);
  } catch (error) {
    next(error);
  }
};

// @desc    Kullanıcının halka açık profilini ve vitrinini getir
// @route   GET /api/users/:id/public-profile
// @access  Public
const getPublicProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-password')
      .populate({
        path: 'featuredTrack',
        populate: {
          path: 'project',
          select: 'title coverImageUrl description artist',
        },
      });

    if (!user) {
      return res.status(404).json({ success: false, message: 'Kullanıcı bulunamadı' });
    }

    // Profil yorumlarını getir
    const comments = await ProfileComment.find({ profileUser: user._id })
      .populate('author', 'name profilePicture')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      user,
      comments,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Kullanıcı profilini ve stüdyo ayarlarını güncelle
// @route   PUT /api/users/profile
// @access  Private
const updateProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'Kullanıcı bulunamadı' });
    }

    if (req.body.name !== undefined) user.name = req.body.name;
    if (req.body.bio !== undefined) user.bio = req.body.bio;
    if (req.body.location !== undefined) user.location = req.body.location;
    if (req.body.profilePicture !== undefined) user.profilePicture = req.body.profilePicture;
    if (req.body.bannerImageUrl !== undefined) user.bannerImageUrl = req.body.bannerImageUrl;
    if (req.body.studioTheme !== undefined) user.studioTheme = req.body.studioTheme;
    if (req.body.featuredTrack !== undefined) {
      user.featuredTrack = req.body.featuredTrack ? req.body.featuredTrack : null;
    }

    // Şifre güncelleniyorsa pre-save hook tekrar çalışır ve hashler
    if (req.body.password) {
      user.password = req.body.password;
    }

    const updatedUser = await user.save();

    res.json({
      _id: updatedUser._id,
      name: updatedUser.name,
      email: updatedUser.email,
      role: updatedUser.role,
      profilePicture: updatedUser.profilePicture,
      bannerImageUrl: updatedUser.bannerImageUrl,
      bio: updatedUser.bio,
      location: updatedUser.location,
      studioTheme: updatedUser.studioTheme,
      featuredTrack: updatedUser.featuredTrack,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Kullanıcının vitrine koyabileceği tüm şarkılarını getir
// @route   GET /api/users/me/tracks
// @access  Private
const getMyTracks = async (req, res, next) => {
  try {
    const projects = await Project.find({ artist: req.user._id }).populate('tracks');
    const tracks = [];
    projects.forEach((proj) => {
      if (proj.tracks && Array.isArray(proj.tracks)) {
        proj.tracks.forEach((tr) => {
          tracks.push({
            _id: tr._id,
            title: tr.title,
            audioUrl: tr.audioUrl,
            duration: tr.duration,
            coverImageUrl: tr.coverImageUrl || proj.coverImageUrl,
            projectTitle: proj.title,
            projectId: proj._id,
          });
        });
      }
    });
    res.json(tracks);
  } catch (error) {
    next(error);
  }
};

// @desc    Profile yeni ziyaretçi yorumu ekle
// @route   POST /api/users/:id/comments
// @access  Private
const addProfileComment = async (req, res, next) => {
  try {
    const { content } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Yorum içeriği boş olamaz' });
    }

    const targetUser = await User.findById(req.params.id);
    if (!targetUser) {
      return res.status(404).json({ message: 'Kullanıcı bulunamadı' });
    }

    const newComment = await ProfileComment.create({
      profileUser: targetUser._id,
      author: req.user._id,
      content: content.trim(),
    });

    await newComment.populate('author', 'name profilePicture');

    res.status(201).json(newComment);
  } catch (error) {
    next(error);
  }
};

// @desc    Profil yorumunu sil
// @route   DELETE /api/users/comments/:commentId
// @access  Private
const deleteProfileComment = async (req, res, next) => {
  try {
    const comment = await ProfileComment.findById(req.params.commentId);
    if (!comment) {
      return res.status(404).json({ message: 'Yorum bulunamadı' });
    }

    // Yalnızca yorumun yazarı veya profilin sahibi silebilir
    const isAuthor = comment.author.toString() === req.user._id.toString();
    const isProfileOwner = comment.profileUser.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isAuthor && !isProfileOwner && !isAdmin) {
      return res.status(403).json({ message: 'Bu yorumu silme yetkiniz yok' });
    }

    await comment.deleteOne();
    res.json({ success: true, message: 'Yorum silindi' });
  } catch (error) {
    next(error);
  }
};

// @desc    Kullanıcıyı sil (Admin)
// @route   DELETE /api/users/:id
// @access  Private/Admin
const deleteUser = async (req, res, next) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ message: 'User removed successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc    Belirli bir sanatçının projelerini listele
// @route   GET /api/users/:id/projects
// @access  Public
const getProjectsByArtist = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select('-password');

    if (!user) {
      return res.status(404).json({ success: false, message: 'Artist not found' });
    }

    const projects = await Project.find({ artist: req.params.id })
      .populate('artist', 'name email profilePicture')
      .populate('tracks', 'title audioUrl duration')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      artist: { _id: user._id, name: user.name, profilePicture: user.profilePicture },
      count: projects.length,
      projects,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllUsers,
  getPublicProfile,
  updateProfile,
  getMyTracks,
  addProfileComment,
  deleteProfileComment,
  deleteUser,
  getProjectsByArtist,
};
