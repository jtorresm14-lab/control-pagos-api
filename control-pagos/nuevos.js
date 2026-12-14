// ===== EXAMEN FINAL: nuevos requerimientos (se carga después de app.js) =====
const API = API_URL;
USUARIOS.push({ usuario: 'admin', clave: 'admin123', nombre: 'Administrador', rol: 'asistente', admin: true });
const esAdmin = () => !!usuarioActual()?.admin;
const prefijoMes = (a, m) => `${a}-${String(m + 1).padStart(2, '0')}`;
const suma = (lista) => lista.reduce((s, p) => s + Math.round(p.monto * 100), 0) / 100;

// Los métodos de pago viven en el mismo almacén (esMetodo: true) y no se deben perder al guardar
const leerMetodos = () => leerTodo().filter((r) => r.esMetodo);
leerPagos = () => leerTodo().filter((r) => !r.esPrestamo && !r.esCaja && !r.esMetodo);
guardarPagos = (x) => guardarRegistros([...x, ...leerPrestamos(), ...leerCaja(), ...leerMetodos()]);
guardarPrestamos = (x) => guardarRegistros([...leerPagos(), ...x, ...leerCaja(), ...leerMetodos()]);
guardarCaja = (x) => guardarRegistros([...leerPagos(), ...leerPrestamos(), ...x, ...leerMetodos()]);
const guardarMetodos = (x) => guardarRegistros([...leerPagos(), ...leerPrestamos(), ...leerCaja(), ...x]);

// REQ 1: solo lo no pagado del mes; en el mes actual, además lo atrasado
pagosDelMes = () => {
  const elegido = prefijoMes(vista.anio, vista.mes);
  const actual = elegido === hoyISO().slice(0, 7);
  return leerPagos()
    .filter((p) => !p.pagado && (p.vencimiento.startsWith(elegido) || (actual && p.vencimiento.slice(0, 7) < elegido)))
    .sort((a, b) => a.vencimiento.localeCompare(b.vencimiento));
};

// REQ 1: reporte mensual en PDF (aquí sí salen las pagadas)
function crearPDF() {
  const mes = prefijoMes(vista.anio, vista.mes);
  const lista = leerPagos().filter((p) => p.vencimiento.startsWith(mes));
  const doc = new jspdf.jsPDF();
  doc.text(`Reporte de deudas - ${MESES[vista.mes]} ${vista.anio}`, 14, 16);
  doc.setFontSize(10);
  doc.text(`Total ${soles(suma(lista))} | Pagado ${soles(suma(lista.filter((p) => p.pagado)))} | Por pagar ${soles(suma(lista.filter((p) => !p.pagado)))}`, 14, 24);
  doc.autoTable({ startY: 30, head: [['Beneficiario', 'Concepto', 'Vence', 'Monto', 'Estado', 'Pagado el']],
    body: lista.map((p) => [p.beneficiario, p.concepto, fechaCorta(p.vencimiento), soles(p.monto), estadoDe(p), p.pagado ? fechaCorta(p.fechaPago) : '-']) });
  return { doc, nombre: `reporte-${mes}.pdf` };
}

async function enviarReporte() {
  const { doc, nombre } = crearPDF();
  aviso('Enviando reporte…');
  try {
    const r = await fetch(`${API}/enviar-reporte`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre, pdf: doc.output('datauristring').split(',')[1] }) });
    if (!r.ok) throw new Error((await r.json()).error);
    aviso('Reporte enviado al correo');
  } catch (e) {
    doc.save(nombre);
    aviso('No se pudo enviar. Se descargó el PDF.');
  }
}

// REQ 2: pago directo a proveedores con el método configurado por el administrador
document.body.insertAdjacentHTML('beforeend', `
<dialog id="dlg-directo"><form id="form-directo">
  <h3>Pagar a proveedor</h3><p id="directo-detalle" class="sub"></p>
  <label>Método de pago <select name="metodo" required></select></label>
  <label>Celular o cuenta del proveedor <input name="destino" required minlength="9"></label>
  <p class="nota">Pago simulado: no mueve dinero real.</p>
  <button type="button" class="btn" onclick="this.closest('dialog').close()">Cancelar</button>
  <button class="btn primario">Pagar ahora</button>
</form></dialog>`);
let idDirecto = null;
function abrirDirecto(id) {
  const metodos = leerMetodos();
  if (!metodos.length) return aviso('El administrador aún no configuró un método de pago');
  const p = buscarPago(id);
  idDirecto = id;
  $('#form-directo').reset();
  $('#directo-detalle').textContent = `${p.beneficiario} · ${soles(p.monto)}`;
  $('#form-directo').elements.metodo.innerHTML = metodos.map((m) => `<option value="${m.id}">${seguro(m.tipo)} · ${seguro(m.alias)} ••${seguro(m.final)}</option>`).join('');
  $('#dlg-directo').showModal();
}

function constancia(lineas) {
  const c = document.createElement('canvas');
  c.width = 500; c.height = 320;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 500, 320);
  g.fillStyle = '#1e1b4b'; g.font = '18px sans-serif';
  lineas.forEach((t, i) => g.fillText(t, 30, 50 + i * 40));
  return c.toDataURL('image/jpeg', 0.85);
}

$('#form-directo').addEventListener('submit', (e) => {
  e.preventDefault();
  const campos = e.target.elements;
  const metodo = leerMetodos().find((m) => m.id === campos.metodo.value);
  const pagos = leerPagos();
  const pago = pagos.find((p) => p.id === idDirecto);
  if (!metodo || !pago || pago.pagado) return;
  const operacion = 'SIM-' + Date.now().toString().slice(-8);
  Object.assign(pago, { pagado: true, fechaPago: hoyISO(), medio: metodo.tipo });
  pago.voucher = { nombre: `${operacion}.jpg`, tipo: 'image/jpeg', datos: constancia([
    'CONSTANCIA DE PAGO (SIMULADO)', `Proveedor: ${pago.beneficiario}`, `Destino: ${campos.destino.value}`,
    `Monto: ${soles(pago.monto)}`, `Método: ${metodo.tipo} ••${metodo.final}`, `Operación: ${operacion}`, `Fecha: ${fechaCorta(hoyISO())}`]) };
  anotar(pago, 'Pagó desde el sistema', `${metodo.tipo} · ${operacion}`);
  if (!guardarPagos(pagos)) return;
  $('#dlg-directo').close();
  render();
  aviso('Proveedor pagado');
});

const accionesBase = accionesDe;
accionesDe = (pago, estado) => (!pago.pagado && pago.tipo === 'Proveedor' && usuarioActual().rol === 'asistente'
  ? boton('directo', pago.id, 'Pagar con billetera o tarjeta', 'primario') : '') + accionesBase(pago, estado);
ACCIONES.directo = abrirDirecto;

// REQ 3: notificaciones en el dispositivo (Web Push, llegan con el sistema cerrado)
async function activarAvisos() {
  try {
    if (!('PushManager' in window)) return aviso('Este navegador no admite notificaciones');
    if (await Notification.requestPermission() !== 'granted') return aviso('Permiso de notificaciones denegado');
    await navigator.serviceWorker.register('sw.js');
    const sw = await navigator.serviceWorker.ready;
    const { clave } = await (await fetch(`${API}/suscribir`)).json();
    const sub = await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave });
    const r = await fetch(`${API}/suscribir`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub) });
    if (!r.ok) throw new Error();
    await fetch(`${API}/notificar`);
    aviso('Avisos activados en este dispositivo');
  } catch {
    aviso('No se pudieron activar. Revisa la configuración de la API.');
  }
}

// REQ 4: gráfico de 12 meses (nivel 1) y detalle del mes (nivel 2). Solo administrador
function renderGrafico(mesElegido) {
  const caja = $('#vista-grafico');
  if (mesElegido) caja.dataset.mes = mesElegido;
  const meses = Array.from({ length: 12 }, (_, i) => {
    const f = new Date(hoy.getFullYear(), hoy.getMonth() - 11 + i, 1);
    const clave = prefijoMes(f.getFullYear(), f.getMonth());
    const lista = leerPagos().filter((p) => p.vencimiento.startsWith(clave));
    return { clave, nombre: `${MESES[f.getMonth()].slice(0, 3)} ${String(f.getFullYear()).slice(2)}`, lista, total: suma(lista) };
  });
  const mayor = Math.max(1, ...meses.map((m) => m.total));
  const elegido = meses.find((m) => m.clave === caja.dataset.mes);
  caja.innerHTML = elegido ? `
    <button class="btn" data-volver>‹ Volver al gráfico</button>
    <h3>Deudas de ${elegido.nombre} · ${soles(elegido.total)}</h3>
    <div style="overflow-x:auto"><table class="tabla"><thead><tr><th>Beneficiario</th><th>Concepto</th><th>Vence</th><th>Monto</th><th>Estado</th><th></th></tr></thead><tbody>
    ${elegido.lista.map((p) => `<tr><td>${seguro(p.beneficiario)}</td><td>${seguro(p.concepto)}</td><td>${fechaCorta(p.vencimiento)}</td><td>${soles(p.monto)}</td><td>${estadoDe(p)}</td><td>${p.voucher ? boton('ver', p.id, 'Voucher', 'suave') : ''}</td></tr>`).join('') || '<tr><td colspan="6">Sin deudas este mes</td></tr>'}
    </tbody></table></div>` : `
    <h3>Total de deudas por mes (últimos 12 meses)</h3>
    <div class="barras">${meses.map((m) => `<button data-mes="${m.clave}" title="${soles(m.total)}"><small>${m.total ? Math.round(m.total) : 0}</small><i style="height:${(m.total / mayor) * 180}px"></i><span>${m.nombre}</span></button>`).join('')}</div>
    <p class="sub">Toca un mes para ver su detalle.</p>`;
}

function renderMetodos() {
  $('#lista-metodos').innerHTML = leerMetodos().map((m) => `<p>${seguro(m.tipo)} · ${seguro(m.alias)} ••${seguro(m.final)} <button class="btn chico enlace rojo" data-quitar="${m.id}">Quitar</button></p>`).join('') || '<p class="sub">Sin métodos configurados</p>';
}

// Pantallas y botones nuevos
$('.pestanas').insertAdjacentHTML('beforeend', '<button class="pestana solo-admin" data-vista="grafico">Gráfico</button><button class="pestana solo-admin" data-vista="config">Métodos de pago</button>');
$('.contenido').insertAdjacentHTML('beforeend', `
<section id="vista-grafico" class="tarjeta" hidden></section>
<section id="vista-config" class="tarjeta" hidden>
  <h3>Billeteras y tarjetas</h3><div id="lista-metodos"></div>
  <form id="form-metodo">
    <label>Tipo <select name="tipo"><option>Yape</option><option>Plin</option><option>Tarjeta</option></select></label>
    <label>Nombre <input name="alias" required placeholder="Ej. Visa BCP del negocio"></label>
    <label>Últimos 4 dígitos <input name="final" required pattern="\\d{4}" maxlength="4" inputmode="numeric"></label>
    <button class="btn primario">Agregar</button>
  </form>
</section>`);
$('#btn-descargar').insertAdjacentHTML('afterend', '<button id="btn-reporte" class="btn">Enviar reporte PDF</button><button id="btn-avisos" class="btn">Activar avisos</button>');
$('#btn-reporte').onclick = enviarReporte;
$('#btn-avisos').onclick = activarAvisos;
$('#filtro-estado option[value="Pagado"]').remove();
document.querySelectorAll('.pestana.solo-admin').forEach((b) => b.addEventListener('click', () => cambiarPestana(b.dataset.vista)));
$('#vista-grafico').addEventListener('click', (e) => {
  if (e.target.closest('[data-volver]')) { delete e.currentTarget.dataset.mes; return renderGrafico(); }
  const mes = e.target.closest('[data-mes]');
  if (mes) return renderGrafico(mes.dataset.mes);
  clickEnTabla(e);
});
$('#form-metodo').addEventListener('submit', (e) => {
  e.preventDefault();
  const datos = Object.fromEntries(new FormData(e.target));
  guardarMetodos([...leerMetodos(), { id: nuevoId(), esMetodo: true, ...datos }]);
  e.target.reset();
  renderMetodos();
});
$('#lista-metodos').addEventListener('click', (e) => {
  const id = e.target.dataset.quitar;
  if (id) { guardarMetodos(leerMetodos().filter((m) => m.id !== id)); renderMetodos(); }
});

const cambiarBase = cambiarPestana;
cambiarPestana = (nombre) => {
  if (!esAdmin() && (nombre === 'grafico' || nombre === 'config')) nombre = 'pagos';
  document.body.classList.toggle('es-admin', esAdmin());
  cambiarBase(nombre);
  $('#vista-grafico').hidden = nombre !== 'grafico';
  $('#vista-config').hidden = nombre !== 'config';
};
const renderBase = render;
render = () => {
  renderBase();
  if (esAdmin()) { renderGrafico(); renderMetodos(); }
};
if (esAdmin()) mostrarPantalla();
else if (usuarioActual()) cambiarPestana(vista.pestana || "pagos");
