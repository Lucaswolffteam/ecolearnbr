const mongoose = require('mongoose');

const { Schema } = mongoose;

// Entidade USUARIO do DER (+ progresso de gamificação e sessões).
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, select: false },
    googleId: { type: String, unique: true, sparse: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    avatarUrl: { type: String, default: '' },
    totalXp: { type: Number, default: 0, min: 0 },
    level: { type: Number, default: 1, min: 1 },
    streak: {
      current: { type: Number, default: 0 },
      longest: { type: Number, default: 0 },
      lastDayKey: { type: String, default: null }, // YYYY-MM-DD (fuso de Brasília)
    },
    // Relação N:M Usuario–Badge do DER
    badges: [
      {
        _id: false,
        badge: { type: Schema.Types.ObjectId, ref: 'Badge' },
        unlockedAt: { type: Date, default: Date.now },
      },
    ],
    // Hash SHA-256 dos refresh tokens ativos (rotação a cada refresh)
    refreshTokens: {
      type: [{ _id: false, hash: String, expiresAt: Date }],
      select: false,
      default: [],
    },
    isActive: { type: Boolean, default: true },
    lastLoginAt: Date,
  },
  { timestamps: true }
);

userSchema.index({ totalXp: -1 });
userSchema.index({ 'streak.lastDayKey': 1 });

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.passwordHash;
    delete ret.refreshTokens;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
