const mongoose = require('mongoose');

const trackNoteSchema = new mongoose.Schema(
  {
    timestamp: {
      type: Number,
      required: true,
      min: 0,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    authorName: {
      type: String,
      default: 'SANATÇI',
    },
  },
  { timestamps: true }
);

const trackSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Track title is required'],
      trim: true,
    },
    audioUrl: {
      type: String,
      required: [true, 'Audio URL is required'],
    },
    coverImageUrl: {
      type: String,
      default: '',
    },
    duration: {
      type: Number, // Saniye cinsinden süre
      default: 0,
      min: [0, 'Duration cannot be negative'],
    },
    bpm: {
      type: Number,
      default: null,
      min: 20,
      max: 300,
    },
    musicalKey: {
      type: String,
      default: '',
      trim: true,
      maxlength: 20,
    },
    notes: {
      type: [trackNoteSchema],
      default: [],
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      // required kaldırıldı, bağımsız şarkı eklenebilir
    },
    artist: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Track must belong to an artist (user)'],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Track', trackSchema);
