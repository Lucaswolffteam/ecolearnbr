const mongoose = require('mongoose');

// Entidade MODULO do DER.
const moduleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, default: '', maxlength: 1000 },
    theme: { type: String, required: true, trim: true }, // tema_ambiental
    order: { type: Number, required: true, unique: true, min: 1 },
    icon: { type: String, default: '' },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Module', moduleSchema);
