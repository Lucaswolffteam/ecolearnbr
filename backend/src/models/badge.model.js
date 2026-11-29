const mongoose = require('mongoose');

// Entidade BADGE do DER. `type` define a regra de desbloqueio automático.
const badgeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, default: '' },
    iconUrl: { type: String, default: '' }, // icone_url
    type: { type: String, enum: ['xp', 'streak', 'manual'], default: 'xp' },
    xpRequired: { type: Number, default: 0, min: 0 }, // xp_necessario
    streakRequired: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Badge', badgeSchema);
