const Project = require('../models/Project');
const Track = require('../models/Track');
const User = require('../models/User');
const crypto = require('crypto');
const { deleteUploadedFile } = require('../utils/fileCleanup');

// @desc    Tüm projeleri getir
// @route   GET /api/projects
// @access  Public
const getAllProjects = async (req, res, next) => {
  try {
    // Sadece giriş yapan kullanıcının kendi projelerini getir (Private Workspace)
    const projects = await Project.find({ artist: req.user._id })
      .populate('artist', 'name email profilePicture')
      .populate({
        path: 'tracks',
        populate: { path: 'artist', select: 'name email profilePicture' }
      });
    res.json(projects);
  } catch (error) {
    next(error);
  }
};

// @desc    Tek bir projeyi ID ile getir
// @route   GET /api/projects/:id
// @access  Public
const getProjectById = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate('artist', 'name email profilePicture')
      .populate({
        path: 'tracks',
        populate: { path: 'artist', select: 'name email profilePicture' }
      });

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    res.json(project);
  } catch (error) {
    next(error);
  }
};

// @desc    Yeni proje oluştur
// @route   POST /api/projects
// @access  Private
const createProject = async (req, res, next) => {
  try {
    const { title, description, coverImageUrl } = req.body;

    const project = await Project.create({
      title,
      description,
      coverImageUrl,
      shareToken: crypto.randomBytes(12).toString('hex'), // Benzersiz paylaşım linki için token
      artist: req.user._id, // Giriş yapan kullanıcı sanatçı olarak atanır
      tracks: [],
    });

    res.status(201).json(project);
  } catch (error) {
    next(error);
  }
};

// @desc    Projeyi güncelle
// @route   PUT /api/projects/:id
// @access  Private (sadece proje sahibi veya admin)
const updateProject = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    // Yetki kontrolü: Sanatçı mı yoksa admin mi?
    if (
      project.artist.toString() !== req.user._id.toString() &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ message: 'Not authorized to update this project' });
    }

    const { title, description, coverImageUrl } = req.body;
    const previousCover = project.coverImageUrl;

    if (title !== undefined && title.trim()) project.title = title.trim();
    if (description !== undefined) project.description = description;
    if (coverImageUrl !== undefined) project.coverImageUrl = coverImageUrl;

    const updatedProject = await project.save();

    if (previousCover && previousCover !== updatedProject.coverImageUrl) {
      const stillUsed = await Project.exists({ coverImageUrl: previousCover });
      if (!stillUsed) deleteUploadedFile(previousCover);
    }

    res.json(updatedProject);
  } catch (error) {
    next(error);
  }
};

// @desc    Projeyi sil
// @route   DELETE /api/projects/:id
// @access  Private (sadece proje sahibi veya admin)
const deleteProject = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    if (
      project.artist.toString() !== req.user._id.toString() &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ message: 'Not authorized to delete this project' });
    }

    const projectTracks = await Track.find({
      $or: [{ project: project._id }, { _id: { $in: project.tracks || [] } }],
    });
    const trackIds = projectTracks.map((t) => t._id);

    if (trackIds.length > 0) {
      await User.updateMany(
        { featuredTrack: { $in: trackIds } },
        { $set: { featuredTrack: null } }
      );
      await Track.deleteMany({ _id: { $in: trackIds } });
    }

    const coverToClean = project.coverImageUrl;
    await project.deleteOne();

    if (coverToClean) {
      const coverUsed = await Project.exists({ coverImageUrl: coverToClean });
      if (!coverUsed) deleteUploadedFile(coverToClean);
    }
    for (const tr of projectTracks) {
      if (tr.audioUrl) {
        const audioUsed = await Track.exists({ audioUrl: tr.audioUrl });
        if (!audioUsed) deleteUploadedFile(tr.audioUrl);
      }
      if (tr.coverImageUrl) {
        const trCoverUsed = await Track.exists({ coverImageUrl: tr.coverImageUrl });
        if (!trCoverUsed) deleteUploadedFile(tr.coverImageUrl);
      }
    }

    res.json({ message: 'Project removed successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc    Share token ile projeyi getir (Misafir Görüntüleme)
// @route   GET /api/projects/shared/:token
// @access  Public
const getSharedProject = async (req, res, next) => {
  try {
    const project = await Project.findOne({ shareToken: req.params.token })
      .populate('artist', 'name profilePicture')
      .populate({
        path: 'tracks',
        populate: { path: 'artist', select: 'name profilePicture' }
      });

    if (!project) {
      return res.status(404).json({ message: 'Shared project not found or token is invalid' });
    }

    res.json(project);
  } catch (error) {
    next(error);
  }
};

// @desc    Share token ile projeyi kütüphaneye ekle (Clone)
// @route   POST /api/projects/shared/:token/clone
// @access  Private
const cloneProject = async (req, res, next) => {
  try {
    const original = await Project.findOne({ shareToken: req.params.token }).populate('tracks');
    if (!original) return res.status(404).json({ message: 'Proje bulunamadı veya link geçersiz.' });
    if (original.artist.toString() === req.user._id.toString())
      return res.status(400).json({ message: 'Bu zaten senin projen!' });

    // Şarkıları klonla
    const clonedTracks = await Promise.all(
      original.tracks.map(t => Track.create({ title: t.title, audioUrl: t.audioUrl, coverImageUrl: t.coverImageUrl || '', duration: t.duration, artist: req.user._id, project: null }))
    );

    // Projeyi klonla
    const cloned = await Project.create({
      title: original.title,
      description: original.description,
      coverImageUrl: original.coverImageUrl,
      shareToken: require('crypto').randomBytes(12).toString('hex'),
      artist: req.user._id,
      tracks: clonedTracks.map(t => t._id),
    });

    // Track'leri klonlanan projeye bağla
    await Track.updateMany({ _id: { $in: clonedTracks.map(t => t._id) } }, { project: cloned._id });

    res.status(201).json(cloned);
  } catch (error) { next(error); }
};

// @desc    Şarkıları başka bir projeye taşı ve bu projeyi sil
// @route   POST /api/projects/:id/move
// @access  Private
const moveProject = async (req, res, next) => {
  try {
    const { targetProjectId } = req.body;
    if (!targetProjectId) {
      return res.status(400).json({ message: 'Target project ID is required' });
    }

    const sourceProject = await Project.findById(req.params.id);
    const targetProject = await Project.findById(targetProjectId);

    if (!sourceProject || !targetProject) {
      return res.status(404).json({ message: 'Source or target project not found' });
    }

    if (
      sourceProject.artist.toString() !== req.user._id.toString() ||
      targetProject.artist.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({ message: 'Not authorized to move to this project' });
    }

    // Şarkıları hedef projeye geçir
    targetProject.tracks.push(...sourceProject.tracks);
    await targetProject.save();

    // Şarkıların project referansını güncelle
    if (sourceProject.tracks.length > 0) {
      await Track.updateMany(
        { _id: { $in: sourceProject.tracks } },
        { project: targetProject._id }
      );
    }

    // Kaynak projeyi sil
    await sourceProject.deleteOne();

    res.json({ message: 'Moved successfully', targetProjectId: targetProject._id });
  } catch (error) {
    next(error);
  }
};

// @desc    Proje içindeki parçaların sırasını güncelle (Drag & Drop Reorder)
// @route   PUT /api/projects/:id/reorder
// @access  Private
const reorderProjectTracks = async (req, res, next) => {
  try {
    const { trackIds } = req.body;
    if (!Array.isArray(trackIds)) {
      return res.status(400).json({ message: 'Geçerli bir parça sırası gönderilmelidir.' });
    }

    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Proje bulunamadı.' });
    }
    if (
      String(project.artist) !== String(req.user._id) &&
      req.user.role !== 'admin'
    ) {
      return res.status(403).json({ message: 'Bu projenin sırasını değiştirme yetkiniz yok.' });
    }

    const existingSet = new Set(project.tracks.map((id) => String(id)));
    const validOrdered = trackIds.filter((id) => existingSet.has(String(id)));
    // Keep any track not in trackIds appended at the end for safety
    const includedSet = new Set(validOrdered.map((id) => String(id)));
    for (const id of project.tracks) {
      if (!includedSet.has(String(id))) validOrdered.push(id);
    }

    project.tracks = validOrdered;
    await project.save();

    const populated = await Project.findById(project._id)
      .populate('artist', 'name email profilePicture')
      .populate({
        path: 'tracks',
        populate: { path: 'artist', select: 'name email profilePicture' },
      });

    res.json(populated);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
  getSharedProject,
  cloneProject,
  moveProject,
  reorderProjectTracks,
};
