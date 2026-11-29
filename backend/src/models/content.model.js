const mongoose = require('mongoose');
const { xpForContent } = require('../utils/gamification');

// Entidade CONTEUDO do DER (artigo, vídeo ou infográfico).
const contentSchema = new mongoose.Schema(
  {
    module: { type: mongoose.Schema.Types.ObjectId, ref: 'Module', required: true, index: true },
    type: { type: String, enum: ['article', 'video', 'infographic'], required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, default: '' }, // texto do artigo
    mediaUrl: { type: String, default: '' }, // url_midia (vídeo/infográfico no S3)
    order: { type: Number, default: 1 },
    xpReward: {
      type: Number,
      min: 0,
      default: function defaultXp() {
        return xpForContent(this.type);
      },
    },
  },
  { timestamps: true }
);

contentSchema.index({ module: 1, order: 1 });

module.exports = mongoose.model('Content', contentSchema);
