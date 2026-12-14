const nodemailer = require('nodemailer');
const { permitirOrigen } = require('./_comun');
module.exports = async (req, res) => {
  permitirOrigen(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  const { pdf, nombre } = req.body || {};
  if (!pdf) return res.status(400).json({ error: 'Falta el PDF' });
  const { CORREO_USUARIO: user, CORREO_CLAVE: pass, CORREO_DESTINO } = process.env;
  try {
    await nodemailer.createTransport({ service: 'gmail', auth: { user, pass } }).sendMail({
      from: user, to: CORREO_DESTINO || user, subject: 'Reporte mensual de deudas', text: 'Se adjunta el reporte.',
      attachments: [{ filename: nombre || 'reporte.pdf', content: pdf, encoding: 'base64' }],
    });
    res.status(200).json({ ok: true });
  } catch (e) { res.status(502).json({ error: e.message }); }
};
