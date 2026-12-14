const { permitirOrigen } = require('./_comun');
const redis = require('./_db');
module.exports = async (req, res) => {
  permitirOrigen(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') return res.status(200).json({ clave: process.env.VAPID_PUBLIC_KEY });
  if (!req.body?.endpoint) return res.status(400).json({ error: 'Suscripción inválida' });
  await redis([['HSET', 'cp:subs', req.body.endpoint, JSON.stringify(req.body)]]);
  res.status(200).json({ ok: true });
};
