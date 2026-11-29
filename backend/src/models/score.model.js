const mongoose = require('mongoose');

const { Schema } = mongoose;

// Entidade PONTUACAO do DER. Cada documento é um lançamento de XP.
// Os índices únicos parciais tornam a concessão de XP idempotente:
// um item (conteúdo/desafio) ou um dia de streak só pontua uma vez por usuário.
const scoreSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    module: { type: Schema.Types.ObjectId, ref: 'Module', default: null },
    kind: { type: String, enum: ['content', 'quiz', 'mission', 'streak', 'answer', 'achievement'], required: true },
    content: { type: Schema.Types.ObjectId, ref: 'Content' },
    challenge: { type: Schema.Types.ObjectId, ref: 'Challenge' },
    dayKey: { type: String }, // somente kind = streak
    questionKey: { type: String }, // kind = answer: 1ª resposta correta de cada questão (ex.: "clima-3")
    achievementId: { type: String }, // kind = achievement: id da conquista (ex.: "mod_clima")
    xp: { type: Number, required: true, min: 0 },
    note: { type: String, maxlength: 1000 }, // evidência/relato da missão
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

scoreSchema.index(
  { user: 1, content: 1 },
  { unique: true, partialFilterExpression: { content: { $type: 'objectId' } } }
);
scoreSchema.index(
  { user: 1, challenge: 1 },
  { unique: true, partialFilterExpression: { challenge: { $type: 'objectId' } } }
);
scoreSchema.index(
  { user: 1, dayKey: 1 },
  { unique: true, partialFilterExpression: { dayKey: { $type: 'string' } } }
);
scoreSchema.index(
  { user: 1, questionKey: 1 },
  { unique: true, partialFilterExpression: { questionKey: { $type: 'string' } } }
);
scoreSchema.index(
  { user: 1, achievementId: 1 },
  { unique: true, partialFilterExpression: { achievementId: { $type: 'string' } } }
);
scoreSchema.index({ user: 1, createdAt: -1 });
scoreSchema.index({ createdAt: -1 });
scoreSchema.index({ module: 1, kind: 1 });

module.exports = mongoose.model('Score', scoreSchema);
