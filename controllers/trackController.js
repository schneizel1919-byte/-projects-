const Track = require('../models/Track');
const Project = require('../models/Project');
const User = require('../models/User');
const { deleteUploadedFile } = require('../utils/fileCleanup');

// @desc    Bir projeye ait tüm track'leri getir
// @route   GET /api/tracks/project/:projectId
// @access  Public
const getTracksByProject = async (req, res, next) => {
  try {
    const tracks = await Track.find({ project: req.params.projectId }).populate('artist', 'name profilePicture');
    res.json(tracks);
  } catch (error) {
    next(error);
  }
};

// @desc    Tek bir track getir
// @route   GET /api/tracks/:id
// @access  Public
const getTrackById = async (req, res, next) => {
  try {
    const track = await Track.findById(req.params.id)
      .populate('project', 'title')
      .populate('artist', 'name profilePicture');

    if (!track) {
      return res.status(404).json({ message: 'Track not found' });
    }

    res.json(track);
  } catch (error) {
    next(error);
  }
};

// @desc    Yeni track ekle
// @route   POST /api/tracks
// @access  Private
const createTrack = async (req, res, next) => {
  try {
    const { title, audioUrl, coverImageUrl, duration, bpm, musicalKey, projectId } = req.body;

    let project = null;
    if (projectId) {
      project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({ message: 'Project not found' });
      }
      
      // Yalnızca proje sahibi veya admin track ekleyebilir
      if (
        project.artist.toString() !== req.user._id.toString() &&
        req.user.role !== 'admin'
      ) {
        return res.status(403).json({ message: 'Not authorized to add tracks to this project' });
      }
    }

    const parsedBpm = bpm !== undefined && bpm !== '' && bpm !== null ? Number(bpm) : null;

    const track = await Track.create({
      title,
      audioUrl,
      coverImageUrl: coverImageUrl || '',
      duration,
      bpm: Number.isFinite(parsedBpm) && parsedBpm >= 20 && parsedBpm <= 300 ? Math.round(parsedBpm) : null,
      musicalKey: typeof musicalKey === 'string' ? musicalKey.trim().slice(0, 20) : '',
      project: projectId || null,
      artist: req.user._id, // Şarkının sahibi
    });

    if (project) {
      // Oluşturulan track'i projenin tracks dizisine ekle
      project.tracks.push(track._id);
      await project.save();
    }

    res.status(201).json(track);
  } catch (error) {
    next(error);
  }
};

// @desc    Track'i sil
// @route   DELETE /api/tracks/:id
// @access  Private
const deleteTrack = async (req, res, next) => {
  try {
    const track = await Track.findById(req.params.id);

    if (!track) {
      return res.status(404).json({ message: 'Track not found' });
    }

    // Yetki kontrolü: Track'in sahibi, proje sahibi veya admin silebilir
    let isAuthorized = req.user.role === 'admin';
    if (track.artist && track.artist.toString() === req.user._id.toString()) {
      isAuthorized = true;
    }

    const project = await Project.findById(track.project);
    if (project && project.artist.toString() === req.user._id.toString()) {
      isAuthorized = true;
    }

    if (!isAuthorized) {
      return res.status(403).json({ message: 'Not authorized to delete this track' });
    }

    // Track'i projeden de kaldır
    if (project) {
      project.tracks = project.tracks.filter(
        (t) => t.toString() !== track._id.toString()
      );
      await project.save();
    }

    const audioToClean = track.audioUrl;
    const coverToClean = track.coverImageUrl;

    await User.updateMany(
      { featuredTrack: track._id },
      { $set: { featuredTrack: null } }
    );

    await track.deleteOne();

    // Başka track (ör. klon) kullanmıyorsa diskten temizle
    if (audioToClean) {
      const audioUsed = await Track.exists({ audioUrl: audioToClean });
      if (!audioUsed) deleteUploadedFile(audioToClean);
    }
    if (coverToClean) {
      const coverUsed = await Track.exists({ coverImageUrl: coverToClean });
      if (!coverUsed) deleteUploadedFile(coverToClean);
    }

    res.json({ message: 'Track removed successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc    Track bilgilerini güncelle (başlık, kapak, BPM, müzikal ton)
// @route   PUT /api/tracks/:id
// @access  Private
const updateTrack = async (req, res, next) => {
  try {
    const track = await Track.findById(req.params.id);
    if (!track) {
      return res.status(404).json({ message: 'Parça bulunamadı.' });
    }

    let isAuthorized = req.user.role === 'admin' || String(track.artist) === String(req.user._id);
    if (!isAuthorized && track.project) {
      const project = await Project.findById(track.project);
      if (project && String(project.artist) === String(req.user._id)) {
        isAuthorized = true;
      }
    }
    if (!isAuthorized) {
      return res.status(403).json({ message: 'Bu parçayı düzenleme yetkiniz yok.' });
    }

    const { title, coverImageUrl, bpm, musicalKey, duration } = req.body;
    const prevCover = track.coverImageUrl;

    if (typeof title === 'string' && title.trim()) {
      track.title = title.trim();
    }
    if (coverImageUrl !== undefined) {
      track.coverImageUrl = coverImageUrl || '';
    }
    if (bpm !== undefined) {
      if (bpm === null || bpm === '') {
        track.bpm = null;
      } else {
        const parsed = Number(bpm);
        if (Number.isFinite(parsed) && parsed >= 20 && parsed <= 300) {
          track.bpm = Math.round(parsed);
        }
      }
    }
    if (musicalKey !== undefined) {
      track.musicalKey = typeof musicalKey === 'string' ? musicalKey.trim().slice(0, 20) : '';
    }
    if (duration !== undefined && Number.isFinite(Number(duration)) && Number(duration) >= 0) {
      track.duration = Number(duration);
    }

    const saved = await track.save();
    await saved.populate('artist', 'name email profilePicture');

    if (prevCover && prevCover !== saved.coverImageUrl) {
      const usedElsewhere = await Track.exists({ coverImageUrl: prevCover });
      if (!usedElsewhere) deleteUploadedFile(prevCover);
    }

    res.json(saved);
  } catch (error) {
    next(error);
  }
};

// @desc    Parçaya zaman damgalı stüdyo notu (waveform iğnesi) ekle
// @route   POST /api/tracks/:id/notes
// @access  Private
const addTrackNote = async (req, res, next) => {
  try {
    const track = await Track.findById(req.params.id);
    if (!track) {
      return res.status(404).json({ message: 'Parça bulunamadı.' });
    }

    const rawTime = Number(req.body.timestamp);
    const text = (req.body.text || '').trim();
    if (!Number.isFinite(rawTime) || rawTime < 0) {
      return res.status(400).json({ message: 'Geçerli bir zaman damgası gerekir.' });
    }
    if (!text) {
      return res.status(400).json({ message: 'Not metni boş olamaz.' });
    }

    track.notes.push({
      timestamp: Math.round(rawTime * 10) / 10,
      text: text.slice(0, 200),
      author: req.user._id,
      authorName: req.user.name || 'SANATÇI',
    });
    track.notes.sort((a, b) => a.timestamp - b.timestamp);
    await track.save();

    res.status(201).json(track.notes);
  } catch (error) {
    next(error);
  }
};

// @desc    Parçadan zaman damgalı stüdyo notu sil
// @route   DELETE /api/tracks/:id/notes/:noteId
// @access  Private
const deleteTrackNote = async (req, res, next) => {
  try {
    const track = await Track.findById(req.params.id);
    if (!track) {
      return res.status(404).json({ message: 'Parça bulunamadı.' });
    }

    const note = track.notes.id(req.params.noteId);
    if (!note) {
      return res.status(404).json({ message: 'Not bulunamadı.' });
    }

    const isOwner =
      req.user.role === 'admin' ||
      String(track.artist) === String(req.user._id) ||
      String(note.author) === String(req.user._id);
    if (!isOwner) {
      return res.status(403).json({ message: 'Bu notu silme yetkiniz yok.' });
    }

    note.deleteOne();
    await track.save();
    res.json(track.notes);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getTracksByProject,
  getTrackById,
  createTrack,
  updateTrack,
  deleteTrack,
  addTrackNote,
  deleteTrackNote,
};
