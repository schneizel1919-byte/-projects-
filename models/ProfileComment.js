const mongoose = require('mongoose');

const profileCommentSchema = new mongoose.Schema(
  {
    profileUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    content: {
      type: String,
      required: [true, 'Yorum içeriği boş olamaz'],
      maxlength: [300, 'Yorum en fazla 300 karakter olabilir'],
      trim: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ProfileComment', profileCommentSchema);
