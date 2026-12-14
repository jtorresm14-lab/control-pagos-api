const webpush = require('web-push');
const { permitirOrigen } = require('./_comun');
const redis = require('./_db');
module.exports = async (req, res) => {
  permitirOrigen(req, res);
  webpush.setVapidDetails(`mailto:${process.env.CORREO_USUARIO}`, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
  const [pagos, subs] = await redis([['HVALS', 'cp:pagos'], ['HVALS', 'cp:subs']]);
  const vencen = (pagos || []).map((p) => JSON.parse(p))
    .filter((p) => !p.esPrestamo && !p.esCaja && !p.esMetodo && !p.pagado && p.vencimiento === hoy);
  if (!vencen.length) return res.status(200).json({ vencenHoy: 0 });
  const aviso = JSON.stringify({ titulo: `${vencen.length} deuda(s) vencen hoy`,
    cuerpo: vencen.map((p) => `${p.beneficiario}: S/ ${Number(p.monto).toFixed(2)}`).join('\n') });
  for (const texto of subs || []) {
    const sub = JSON.parse(texto);
    try { await webpush.sendNotification(sub, aviso); }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await redis([['HDEL', 'cp:subs', sub.endpoint]]); }
  }
  res.status(200).json({ vencenHoy: vencen.length });
};
