const asyncHandler = require('../utils/asyncHandler');
const quiz = require('../services/quiz.service');

exports.modules = asyncHandler(async (req, res) => res.json({ modules: await quiz.listModules(req.user) }));
exports.me = asyncHandler(async (req, res) => res.json(await quiz.me(req.user)));
exports.start = asyncHandler(async (req, res) => res.status(201).json(await quiz.startSession(req.user, req.params.order)));
exports.answer = asyncHandler(async (req, res) => res.json(await quiz.answer(req.user, req.params.id, req.body)));
exports.finish = asyncHandler(async (req, res) => res.json(await quiz.finish(req.user, req.params.id)));
