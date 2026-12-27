// Regenera datos.js. Uso: node actualizar.mjs   (requiere Node 18 o superior)
import './nucleo.js';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
const N = globalThis.Nucleo, destino = new URL('./datos.js', import.meta.url);
const pausa = ms => new Promise(r => setTimeout(r, ms));
const pedir = async (u, ms = 20000) => {
  const r = await fetch(u, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`HTTP ${r.status} en ${u}`);
  return r;
};

let previo = { titulares: {} };
try { previo = JSON.parse((await readFile(destino, 'utf8')).replace(/^[^{]*/, '').replace(/;\s*$/, '')); }
catch (e) { if (e.code !== 'ENOENT') throw e; }

const md5Oficial = (await (await pedir(N.BASE + '.md5')).text()).match(/[0-9a-f]{32}/i)[0].toLowerCase();
const crudo = Buffer.from(await (await pedir(N.BASE, 120000)).arrayBuffer());
const md5 = createHash('md5').update(crudo).digest('hex');
if (md5 !== md5Oficial) throw new Error('El MD5 no coincide: descarga incompleta o archivo recién cambiado. Reintenta.');
const { version, filas } = N.leer(crudo.toString('utf8'));
const uy = filas.filter(f => f.pais === 'UY');
if (!uy.length) throw new Error('No hay recursos de Uruguay: no se sobrescribe datos.js');

const paises = {};
for (const f of filas) if (f.tipo === 'ipv4') paises[f.pais] = (paises[f.pais] || 0) + f.valor;

// Titulares: solo se consultan los desconocidos, despacio (RDAP limita con HTTP 429).
const titulares = {}, grupos = Map.groupBy ? Map.groupBy(uy, f => f.org) : uy.reduce((m, f) => m.set(f.org, [...(m.get(f.org) || []), f]), new Map());
for (const fs of grupos.values()) {
  let nombre = fs.map(f => previo.titulares[N.clave(f)]).find(Boolean);
  if (!nombre) {
    const f = fs.find(x => x.tipo === 'asn') || fs[0];
    try {
      const j = await (await pedir(`https://rdap.lacnic.net/rdap/${f.tipo === 'asn' ? 'autnum' : 'ip'}/${f.inicio}`)).json();
      nombre = j.entities?.find(e => e.roles?.includes('registrant'))?.vcardArray?.[1]?.find(v => v[0] === 'fn')?.[3];
    } catch (e) { console.warn('Titular pendiente:', f.inicio, e.message); }
    await pausa(3000);
  }
  if (nombre) for (const f of fs) titulares[N.clave(f)] = nombre;
}

// Prefijos IPv4 que las redes uruguayas anuncian y que no están registrados como UY.
const cola = uy.filter(f => f.tipo === 'asn').flatMap(f => N.redes(f)), externos = [];
let bgpCompleto = true;
const v4 = uy.filter(f => f.tipo === 'ipv4');
await Promise.all([1, 2, 3, 4].map(async () => {
  while (cola.length) {
    const asn = cola.shift();
    try {
      const j = await (await pedir(`https://stat.ripe.net/data/announced-prefixes/data.json?resource=${asn}`)).json();
      for (const { prefix } of j.data.prefixes)
        if (!prefix.includes(':') && !N.buscar(v4, prefix.split('/')[0]).fila) externos.push({ asn, prefijo: prefix });
    } catch (e) { bgpCompleto = false; console.warn('BGP pendiente:', asn, e.message); }
  }
}));
externos.sort((a, b) => a.asn.localeCompare(b.asn) || a.prefijo.localeCompare(b.prefijo));

const datos = { version, md5, uy, paises, titulares, externos: bgpCompleto ? externos : previo.externos || externos };
await writeFile(destino, 'window.DATOS = ' + JSON.stringify(datos) + ';\n');
console.log(`Versión ${version}: ${uy.length} recursos UY, ${N.sumaV4(uy)} IPv4, ${externos.length} prefijos externos.`);
