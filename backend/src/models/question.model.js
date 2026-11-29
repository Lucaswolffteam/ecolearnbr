const mongoose = require('mongoose');

// Entidade QUESTAO do DER.
const questionSchema = new mongoose.Schema(
  {
    challenge: { type: mongoose.Schema.Types.ObjectId, ref: 'Challenge', required: true, index: true },
    key: { type: String, unique: true, sparse: true }, // chave estável do banco de 60 questões (ex.: "clima-3")
    statement: { type: String, required: true, trim: true }, // enunciado
    options: {
      type: [String],
      validate: {
        validator: (v) => Array.isArray(v) && v.length >= 2 && v.length <= 6,
        message: 'Uma questão deve ter entre 2 e 6 alternativas.',
      },
    },
    correctIndex: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: function inRange(v) {
          return !Array.isArray(this.options) || v < this.options.length;
        },
        message: 'correctIndex fora do intervalo das alternativas.',
      },
    }, // resposta_correta
    points: { type: Number, default: 1, min: 0 },
    explanation: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Question', questionSchema);
