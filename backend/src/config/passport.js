const passport = require('passport');
const { Strategy: GoogleStrategy } = require('passport-google-oauth20');
const env = require('./env');
const User = require('../models/user.model');
const gamification = require('../services/gamification.service');

// Login social Google (RF01). Só é ativado se GOOGLE_CLIENT_ID/SECRET estiverem definidos.
function configurePassport() {
  if (!env.google.clientId || !env.google.clientSecret) return false;

  passport.use(
    new GoogleStrategy(
      {
        clientID: env.google.clientId,
        clientSecret: env.google.clientSecret,
        callbackURL: env.google.callbackUrl,
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const email = profile.emails && profile.emails[0] && profile.emails[0].value.toLowerCase();
          const verified = profile._json && profile._json.email_verified;
          if (!email || !verified) return done(null, false);

          let user = await User.findOne({ $or: [{ googleId: profile.id }, { email }] });
          if (!user) {
            user = await User.create({
              name: profile.displayName || email.split('@')[0],
              email,
              googleId: profile.id,
              avatarUrl: (profile.photos && profile.photos[0] && profile.photos[0].value) || '',
            });
            await gamification.checkBadges(user); // Eco-Iniciante
          } else if (!user.googleId) {
            user.googleId = profile.id; // vincula conta existente (e-mail verificado pelo Google)
            await user.save();
          }
          if (!user.isActive) return done(null, false);
          return done(null, user);
        } catch (err) {
          return done(err);
        }
      }
    )
  );
  return true;
}

module.exports = { configurePassport, passport };
