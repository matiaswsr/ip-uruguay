const N = window.Nucleo, D = window.DATOS, $ = id => document.getElementById(id);
const num = n => Math.round(n).toLocaleString('es-UY');
const pct = x => (x * 100).toLocaleString('es-UY', { maximumFractionDigits: 1 }) + ' %';
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fecha = f => /^\d{8}$/.test(f) ? `${f.slice(0, 4)}-${f.slice(4, 6)}-${f.slice(6)}` : '—';
const nombres = new Intl.DisplayNames(['es'], { type: 'region' });
const pais = c => { try { return nombres.of(c); } catch { return c; } };
const ESTADO = { allocated: 'Asignado a proveedor', assigned: 'Asignado a usuario final' };

let filas = D.uy, version = D.version, completo = false, paises = D.paises, limite = 200, titulares = new Map();

// El id de organización agrupa recursos dentro de un archivo; el nombre sale de cualquiera ya conocido.
function prepararTitulares() {
  titulares = new Map();
  for (const f of filas) { const n = D.titulares[N.clave(f)]; if (n) titulares.set(f.org, n); }
}
const titular = f => titulares.get(f.org) || '';
const enlace = f => `https://rdap.lacnic.net/rdap/${f.tipo === 'asn' ? 'autnum' : 'ip'}/${f.inicio}`;

function globo(el, html) {
  const g = $('globo');
  const mover = e => {
    g.innerHTML = typeof html === 'function' ? html(e) : html; g.hidden = false;
    const r = el.getBoundingClientRect(), x = e.clientX || r.left, y = e.clientY || r.top;
    g.style.left = Math.max(8, Math.min(x + 12, innerWidth - g.offsetWidth - 8)) + 'px';
    g.style.top = Math.max(8, y - g.offsetHeight - 12) + 'px';
  };
  el.addEventListener('pointermove', mover); el.addEventListener('focus', mover);
  for (const s of ['pointerleave', 'blur']) el.addEventListener(s, () => { g.hidden = true; });
}

function barras(id, datos, total, destacado) {
  const max = Math.max(...datos.map(d => d[1]));
  $(id).innerHTML = '<ul class="space-y-3 text-sm">' + datos.map(([n, v]) => `<li tabindex="0"><div>${esc(n)}</div>
    <div class="flex items-center gap-2"><div class="h-3 rounded-r" style="width:${v / max * 70}%;min-width:2px;background:var(${n === destacado ? '--destacado' : '--serie'})"></div><span class="suave tabular-nums">${num(v)}</span></div></li>`).join('') + '</ul>';
  [...$(id).querySelectorAll('li')].forEach((li, i) => globo(li, `${esc(datos[i][0])}<br><b>${num(datos[i][1])}</b> direcciones (${pct(datos[i][1] / total)})`));
}

function historia(uy) {
  const porAnio = {};
  for (const f of uy) if (f.tipo === 'ipv4') porAnio[f.fecha.slice(0, 4)] = (porAnio[f.fecha.slice(0, 4)] || 0) + f.valor;
  const ini = Math.min(...Object.keys(porAnio)), fin = +version.slice(0, 4), p = [];
  for (let a = ini, s = 0; a <= fin; a++) p.push([a, s += porAnio[a] || 0]);
  const W = 1000, H = 300, I = 60, Dx = 20, max = Math.ceil(p.at(-1)[1] / 5e5) * 5e5;
  const x = a => I + (a - ini) / (fin - ini) * (W - I - Dx), y = v => 270 - v / max * 245;
  let s = '';
  for (let v = 0; v <= max; v += 5e5) s += `<line x1="${I}" x2="${W - Dx}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grilla)"/><text x="${I - 8}" y="${y(v) + 4}" text-anchor="end">${v ? (v / 1e6).toLocaleString('es-UY') + ' M' : 0}</text>`;
  for (let a = Math.ceil(ini / 5) * 5; a <= fin; a += 5) s += `<text x="${x(a)}" y="292" text-anchor="middle">${a}</text>`;
  const pts = p.map(([a, v]) => `${x(a)},${y(v)}`).join(' ');
  s += `<polygon points="${x(ini)},270 ${pts} ${x(fin)},270" fill="var(--serie)" opacity=".1"/><polyline points="${pts}" fill="none" stroke="var(--serie)" stroke-width="2" stroke-linejoin="round"/>
    <line id="guia" y1="20" y2="270" stroke="var(--tinta2)" visibility="hidden"/><circle id="punto" r="5" cx="${x(fin)}" cy="${y(p.at(-1)[1])}" fill="var(--serie)" stroke="var(--superficie)" stroke-width="2"/>`;
  $('historia').innerHTML = `<div class="overflow-x-auto"><svg viewBox="0 0 ${W} ${H}" class="w-full min-w-[40rem] text-[13px]" style="fill:var(--tinta2)" role="img" aria-label="Direcciones IPv4 acumuladas de ${ini} a ${fin}: ${num(p.at(-1)[1])}">${s}</svg></div>`;
  const svg = $('historia').querySelector('svg');
  globo(svg, e => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W;
    const [a, v] = p[Math.max(0, Math.min(p.length - 1, Math.round((px - I) / (W - I - Dx) * (fin - ini))))];
    const g = $('guia'); g.setAttribute('x1', x(a)); g.setAttribute('x2', x(a)); g.setAttribute('visibility', 'visible');
    $('punto').setAttribute('cx', x(a)); $('punto').setAttribute('cy', y(v));
    return `${a}<br><b>${num(v)}</b> direcciones<br>+${num(porAnio[a] || 0)} ese año`;
  });
  svg.addEventListener('pointerleave', () => { $('guia').setAttribute('visibility', 'hidden'); $('punto').setAttribute('cx', x(fin)); $('punto').setAttribute('cy', y(p.at(-1)[1])); });
  $('historiaTabla').innerHTML = `<table class="tabular-nums"><thead><tr><th class="pr-6 text-left">Año</th><th class="pr-6 text-right">Nuevas</th><th class="text-right">Acumuladas</th></tr></thead><tbody>${p.map(([a, v]) => `<tr><td class="pr-6">${a}</td><td class="pr-6 text-right">${num(porAnio[a] || 0)}</td><td class="text-right">${num(v)}</td></tr>`).join('')}</tbody></table>`;
}

function seleccion() {
  const c = $('pais').value, t = $('tipo').value, q = $('filtro').value.trim().toLowerCase();
  return filas.filter(f => f.pais === c && (!t || f.tipo === t))
    .map(f => ({ f, redes: N.redes(f), titular: titular(f) }))
    .filter(r => !q || `${r.redes.join(' ')} ${r.titular} ${fecha(r.f.fecha)}`.toLowerCase().includes(q));
}

function tabla() {
  const s = seleccion();
  $('cuenta').textContent = `${num(s.length)} registros · ${num(N.sumaV4(s.map(r => r.f)))} direcciones IPv4`;
  $('filas').innerHTML = s.slice(0, limite).map(({ f, redes, titular: t }) => `<tr class="border-b border-borde/60 align-top transition-colors last:border-0 hover:bg-celeste/5 *:px-4 *:py-3">
    <td class="font-mono">${redes.length > 4 ? `${redes[0]} a ${redes.at(-1)}` : redes.join('<br>')}</td>
    <td>${t ? esc(t) : `<a href="${esc(enlace(f))}" target="_blank" rel="noopener">Consultar en RDAP</a>`}</td>
    <td class="text-right">${f.tipo === 'ipv4' ? num(f.valor) : '—'}</td>
    <td class="whitespace-nowrap">${fecha(f.fecha)}</td><td class="suave">${ESTADO[f.estado]}</td></tr>`).join('')
    || '<tr><td colspan="5" class="py-6 text-center">Ningún registro coincide con el filtro.</td></tr>';
  $('mas').hidden = s.length <= limite;
}

function pintar() {
  prepararTitulares();
  const uy = filas.filter(f => f.pais === 'UY'), cuantos = t => uy.filter(f => f.tipo === t);
  const total = N.sumaV4(uy), region = Object.values(paises).reduce((a, b) => a + b, 0), porT = new Map();
  for (const f of uy) if (f.tipo === 'ipv4') { const k = titular(f) || `Sin nombre (${f.inicio})`; porT.set(k, (porT.get(k) || 0) + f.valor); }
  const orden = [...porT].sort((a, b) => b[1] - a[1]), rank = Object.entries(paises).sort((a, b) => b[1] - a[1]);
  $('resumen').innerHTML = [
    ['Direcciones IPv4', num(total), `${cuantos('ipv4').length} bloques`],
    ['Bloques IPv6', num(cuantos('ipv6').length), 'el mayor es un /' + Math.min(...cuantos('ipv6').map(f => f.valor))],
    ['Sistemas autónomos', num(cuantos('asn').reduce((s, f) => s + f.valor, 0)), 'ASN registrados'],
    ['Puesto en LACNIC', `${rank.findIndex(r => r[0] === 'UY') + 1}.º de ${rank.length}`, `${pct(total / region)} de las IPv4 asignadas`],
  ].map(([a, b, c], i) => `<div class="rounded-2xl border border-borde bg-panel p-4 shadow-lg shadow-marino/50 sm:p-6"><p class="suave text-sm">${a}</p><p class="my-1 font-titulo text-2xl font-semibold tracking-tight sm:text-3xl ${i === 3 ? 'text-sol' : ''}">${b}</p><p class="suave text-sm">${c}</p></div>`).join('');

  const otros = orden.slice(8).reduce((s, o) => s + o[1], 0);
  barras('titulares', [...orden.slice(0, 8), ...(otros ? [[`Otros (${orden.length - 8})`, otros]] : [])], total);
  const top = rank.slice(0, 10); if (!top.some(r => r[0] === 'UY')) top.push(rank.find(r => r[0] === 'UY'));
  barras('paises', top.map(([c, v]) => [pais(c), v]), region, pais('UY'));
  historia(uy);

  const antes = $('pais').value || 'UY', codigos = completo ? Object.keys(paises) : ['UY'];
  $('pais').innerHTML = codigos.map(c => [c, pais(c)]).sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([c, n]) => `<option value="${esc(c)}">${esc(n)}</option>`).join('')
    + (completo ? '' : '<option value="+">Cargar los demás países…</option>');
  $('pais').value = codigos.includes(antes) ? antes : 'UY';
  $('externos').innerHTML = D.externos.map(e => `<li><span class="font-mono">${esc(e.prefijo)}</span> <span class="suave">por ${esc(e.asn)}</span></li>`).join('') || '<li>Ninguno.</li>';
  tabla();
}

const pedir = async (u, ms) => {
  const r = await fetch(u, { cache: 'no-cache', signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
};

function diferencias(nuevas) {
  const a = new Map(D.uy.map(f => [N.clave(f), f])), b = new Map(nuevas.map(f => [N.clave(f), f]));
  const lista = (x, y) => [...x].filter(([k]) => !y.has(k)).flatMap(([, f]) => N.redes(f));
  const altas = lista(b, a), bajas = lista(a, b);
  $('cambios').hidden = !altas.length && !bajas.length;
  $('cambios').innerHTML = `<p class="font-semibold">Cambios desde la copia local del ${fecha(D.version)}</p>`
    + [['Nuevos', altas], ['Retirados', bajas]].filter(x => x[1].length).map(([t, l]) => `<p>${t}: <span class="font-mono text-sm">${l.map(esc).join(', ')}</span></p>`).join('');
}

const DIAS_SIN_PUBLICAR = 3; // LACNIC publica a diario; se toleran demoras breves
const dias = () => Math.max(0, Math.floor((Date.now() - Date.UTC(+version.slice(0, 4), version.slice(4, 6) - 1, +version.slice(6))) / 864e5));
const antiguedad = () => { const d = dias(); return d === 0 ? 'de hoy' : d === 1 ? 'de hace 1 día' : `de hace ${num(d)} días`; };

function avisar(titulo, detalle) {
  $('aviso').hidden = !titulo;
  $('aviso').innerHTML = titulo ? `<p class="font-semibold text-sol"><span aria-hidden="true">⚠ </span>${esc(titulo)}</p><p class="mt-1">${esc(detalle)}</p>` : '';
}
function revisarAntiguedad() {
  if (dias() < DIAS_SIN_PUBLICAR) return avisar();
  avisar('LACNIC no publica datos nuevos', `Su servidor responde, pero el último archivo es del ${fecha(version)}, ${antiguedad()}. Los registros más recientes podrían no figurar.`);
}

async function actualizar(todo) {
  let hayNueva = false;
  $('recargar').disabled = true;
  try {
    $('estado').textContent = `Datos del ${fecha(version)}. Comprobando si LACNIC publicó una versión nueva…`;
    const md5 = (await pedir(N.BASE + '.md5', 15000)).match(/[0-9a-f]{32}/i)?.[0].toLowerCase();
    if (!md5) throw new Error('MD5 no disponible');
    if (md5 === D.md5 && !todo) { $('estado').textContent = `Datos del ${fecha(version)}. Es la última versión publicada por LACNIC.`; revisarAntiguedad(); return true; }
    hayNueva = md5 !== D.md5;
    $('estado').textContent = 'Descargando el archivo de LACNIC (unos 5 MB)…';
    const r = N.leer(await pedir(N.BASE, 120000)), uy = r.filas.filter(f => f.pais === 'UY');
    if (!uy.length) throw new Error('archivo incompleto');
    filas = r.filas; version = r.version; completo = true; paises = {};
    for (const f of filas) if (f.tipo === 'ipv4') paises[f.pais] = (paises[f.pais] || 0) + f.valor;
    diferencias(uy); pintar();
    $('estado').textContent = `Datos del ${fecha(version)}, descargados ahora de LACNIC.`;
    revisarAntiguedad();
    return true;
  } catch (e) {
    console.warn('Actualización fallida:', e);
    $('estado').textContent = `Datos del ${fecha(version)}. No se pudo comprobar si hay una versión más reciente.`;
    avisar(navigator.onLine === false ? 'No tienes conexión a internet' : hayNueva ? 'Hay datos nuevos, pero no se pudieron cargar' : 'No se pudo consultar a LACNIC',
      `Estás viendo los datos guardados del ${fecha(version)}, ${antiguedad()}. La página funciona, pero podrían faltar cambios recientes. Vuelve a intentarlo con el botón «Buscar actualización».`);
    return false;
  } finally { $('recargar').disabled = false; }
}

function exportar(formato) {
  const s = seleccion(), c = $('pais').value.toLowerCase(), redes = t => s.filter(r => r.f.tipo === t).flatMap(r => r.redes);
  if (formato === 'csv') return 'red,tipo,titular,direcciones_ipv4,fecha,estado\r\n' + s.flatMap(r => r.redes.map(x =>
    [x, r.f.tipo, `"${r.titular.replace(/"/g, '""')}"`, r.f.tipo === 'ipv4' ? 2 ** (32 - x.split('/')[1]) : '', fecha(r.f.fecha), r.f.estado].join(','))).join('\r\n') + '\r\n';
  if (formato === 'json') return JSON.stringify(s.map(r => ({ redes: r.redes, tipo: r.f.tipo, titular: r.titular || null, fecha: fecha(r.f.fecha), estado: r.f.estado })), null, 2);
  const fam = [['ipv4', 'inet', 'ipv4_addr', '4'], ['ipv6', 'inet6', 'ipv6_addr', '6']].filter(x => redes(x[0]).length);
  if (formato === 'ipset') return fam.map(([t, i, , n]) => `create ${c}${n} hash:net family ${i} maxelem 131072\n` + redes(t).map(r => `add ${c}${n} ${r}\n`).join('')).join('');
  if (formato === 'nft') return `table inet paises {\n${fam.map(([t, , a, n]) => `  set ${c}${n} {\n    type ${a}\n    flags interval\n    elements = { ${redes(t).join(', ')} }\n  }\n`).join('')}}\n`;
  return s.flatMap(r => r.redes).join('\n') + '\n';
}

$('descargar').onclick = () => {
  const f = $('formato').value, texto = exportar(f);
  if (!texto.trim()) { $('cuenta').textContent = 'Ese formato solo admite redes IPv4 o IPv6.'; return; }
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([f === 'csv' ? '\ufeff' + texto : texto], { type: 'text/plain;charset=utf-8' }));
  a.href = url; a.download = `${$('pais').value.toLowerCase()}-${$('tipo').value || 'todo'}-${version}.${f === 'nft' || f === 'ipset' ? f + '.conf' : f}`;
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('copiar').onclick = async () => {
  try { await navigator.clipboard.writeText(exportar('txt')); $('copiar').textContent = 'Copiado'; }
  catch { $('copiar').textContent = 'No se pudo copiar'; }
  setTimeout(() => { $('copiar').textContent = 'Copiar redes'; }, 2000);
};
$('consulta').onsubmit = e => {
  e.preventDefault();
  const t = $('ip').value.trim(), r = N.buscar(filas, t);
  $('respuesta').textContent = !r.valida ? 'Escribe una dirección IPv4 o IPv6 válida, sin máscara.'
    : r.fila?.pais === 'UY' ? `Sí. ${t} pertenece a ${N.redes(r.fila).join(', ')}${titular(r.fila) ? `, de ${titular(r.fila)}` : ''}, registrada en Uruguay.`
    : r.fila ? `No. ${t} está registrada en ${pais(r.fila.pais)}.`
    : `No. ${t} no está en los bloques registrados en Uruguay.`;
};
$('pais').onchange = async () => {
  limite = 200;
  if ($('pais').value !== '+') return tabla();
  $('pais').value = 'UY'; $('pais').disabled = true; await actualizar(true); $('pais').disabled = false;
};
$('tipo').onchange = $('filtro').oninput = () => { limite = 200; tabla(); };
$('mas').onclick = () => { limite += 500; tabla(); };
$('recargar').onclick = () => actualizar(false);

$('anio').textContent = new Date().getFullYear();
pintar();
actualizar(false);
