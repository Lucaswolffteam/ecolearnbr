const mongoose = require('mongoose');
const { XP } = require('../utils/constants');

// Entidade DESAFIO do DER (quiz ou missão).
const challengeSchema = new mongoose.Schema(
  {
    module: { type: mongoose.Schema.Types.ObjectId, ref: 'Module', required: true, index: true },
    type: { type: String, enum: ['quiz', 'mission'], required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: '' }, // instruções da missão
    xpReward: {
      type: Number,
      min: 0,
      default: function defaultXp() {
        return this.type === 'mission' ? XP.MISSION : XP.QUIZ;
      },
    },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'easy' },
    order: { type: Number, default: 1 },
    // Desafio que precisa estar concluído antes (ex.: "Acordo de Paris" exige "Pegada de Carbono")
    prerequisite: { type: mongoose.Schema.Types.ObjectId, ref: 'Challenge', default: null },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);

challengeSchema.index({ module: 1, order: 1 });

module.exports = mongoose.model('Challenge', challengeSchema);
