const mongoose = require('mongoose');

const { Schema } = mongoose;

// Entidade RESPOSTA do DER: cada alternativa marcada pelo usuário em uma tentativa de quiz.
const answerSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    challenge: { type: Schema.Types.ObjectId, ref: 'Challenge', required: true },
    question: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    attempt: { type: Number, required: true, min: 1 },
    selected: { type: Number, default: null },
    isCorrect: { type: Boolean, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

answerSchema.index({ user: 1, challenge: 1, attempt: 1 });
answerSchema.index({ question: 1 });

module.exports = mongoose.model('Answer', answerSchema);
