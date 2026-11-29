const mongoose = require('mongoose');

// Notificações internas (RF08): estimulam o retorno e avisam conquistas.
const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['badge', 'level', 'reminder', 'info'], default: 'info' },
    title: { type: String, required: true },
    message: { type: String, default: '' },
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
