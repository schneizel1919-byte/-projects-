const mongoose = require('mongoose');

const sharedTrackSubSchema = new mongoose.Schema(
  {
    trackId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Track',
    },
    title: { type: String, default: '' },
    artistName: { type: String, default: '' },
    coverImageUrl: { type: String, default: '' },
    projectTitle: { type: String, default: '' },
    // Stored server-side only; stripped from JSON responses to prevent direct URL download
    audioUrl: { type: String, default: '' },
    // Per BLG403 Spec 3.4 & 3.6: store SHA-256 tokenHash + nonce in DB (never raw HMAC token)
    tokenHash: { type: String, index: true, sparse: true },
    nonce: { type: String, default: '' },
    expiresAt: { type: Date },
    ttlLabel: { type: String, default: '' },
    playCount: { type: Number, default: 0 },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    conversationKey: {
      type: String,
      required: true,
      index: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: ['text', 'track_share'],
      default: 'text',
    },
    text: {
      type: String,
      maxlength: [1000, 'Mesaj en fazla 1000 karakter olabilir'],
      trim: true,
      default: '',
    },
    sharedTrack: {
      type: sharedTrackSubSchema,
      default: null,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

messageSchema.index({ conversationKey: 1, createdAt: 1 });

module.exports = mongoose.model('Message', messageSchema);
