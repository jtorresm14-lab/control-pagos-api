function variable(...finales) {
  const n = Object.keys(process.env).find((k) => finales.some((f) => k === f || k.endsWith('_' + f)));
  return n ? String(process.env[n]).trim() : '';
}
module.exports = async function redis(comandos) {
  const r = await fetch(`${variable('KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL', 'REDIS_REST_URL')}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${variable('KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN', 'REDIS_REST_TOKEN')}` },
    body: JSON.stringify(comandos),
  });
  if (!r.ok) throw new Error('Error en la base de datos');
  return (await r.json()).map((d) => d.result);
};
