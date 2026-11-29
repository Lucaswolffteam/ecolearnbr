// Regras de gamificação conforme o Quadro 1 e a seção 4.6 do TCC.
module.exports = {
  XP: {
    ARTICLE: 10, // leitura de artigo
    INFOGRAPHIC: 10, // leitura de infográfico (tratado como leitura)
    VIDEO: 15, // assistir vídeo
    QUIZ: 30, // quiz com >= 70% de acerto
    MISSION: 50, // conclusão de missão
    STREAK: 10, // bônus por dia consecutivo de acesso
  },
  LEVEL_XP: 100, // sobe de nível a cada 100 XP
  QUIZ_PASS_PERCENT: 70,
  STREAK_BADGE_DAYS: 7,
  TIMEZONE: 'America/Sao_Paulo',
  TZ_OFFSET: '-03:00', // Brasil não adota horário de verão desde 2019
};
