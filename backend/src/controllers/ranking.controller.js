const asyncHandler = require('../utils/asyncHandler');
const ranking = require('../services/ranking.service');

exports.top = asyncHandler(async (req, res) => {
  const { scope, limit } = req.query;
  const entries = await ranking.top({ scope, limit });
  res.json({ scope, entries });
});

exports.me = asyncHandler(async (req, res) => {
  res.json(await ranking.userRank(req.user));
});
