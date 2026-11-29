// Carrega todos os modelos (necessário para registrar os índices em connectDb).
module.exports = {
  User: require('./user.model'),
  Module: require('./module.model'),
  Content: require('./content.model'),
  Challenge: require('./challenge.model'),
  Question: require('./question.model'),
  Answer: require('./answer.model'),
  Score: require('./score.model'),
  Badge: require('./badge.model'),
  QuizSession: require('./quizSession.model'),
  Notification: require('./notification.model'),
};
