const mongoose = require('mongoose');

const { Schema } = mongoose;

// Sessão de um módulo (12 questões). O servidor guarda acertos e sequência; o cliente não informa pontuação.
const quizSessionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    moduleOrder: { type: Number, required: true },
    questions: [{ type: Schema.Types.ObjectId, ref: 'Question' }],
    answers: [
      {
        _id: false,
        question: { type: Schema.Types.ObjectId, ref: 'Question' },
        selected: Number,
        isCorrect: Boolean,
      },
    ],
    hits: { type: Number, default: 0 },
    streak: { type: Number, default: 0 },
    bestStreak: { type: Number, default: 0 },
    finished: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 }, // descarta sessões abandonadas após 24 h
  },
  { versionKey: false }
);

module.exports = mongoose.model('QuizSession', quizSessionSchema);
