// Lógica compartida por la página (app.js) y el actualizador (actualizar.mjs).
(() => {
  const BASE = 'https://ftp.lacnic.net/pub/stats/lacnic/delegated-lacnic-extended-latest';

  const ip4 = t => {
    const p = t.split('.');
    if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null;
    return p.reduce((a, b) => a * 256 + +b, 0);
  };
  const ip4Texto = n => [24, 16, 8, 0].map(k => Math.floor(n / 2 ** k) % 256).join('.');

  const ip6 = t => {
    if (!/^[0-9a-f:]+$/i.test(t) || !t.includes(':')) return null;
    const mitades = t.split('::');
    if (mitades.length > 2) return null;
    const a = mitades[0] ? mitades[0].split(':') : [];
    const b = mitades[1] ? mitades[1].split(':') : [];
    const faltan = 8 - a.length - b.length;
    if (mitades.length === 2 ? faltan < 1 : faltan !== 0) return null;
    const g = [...a, ...Array(mitades.length === 2 ? faltan : 0).fill('0'), ...b];
    if (g.some(x => !/^[0-9a-f]{1,4}$/i.test(x))) return null;
    return g.reduce((n, x) => (n << 16n) + BigInt('0x' + x), 0n);
  };

  // Un rango puede no ser potencia de 2 ni estar alineado: se divide en los CIDR necesarios.
  const cidrs = (inicio, cantidad) => {
    const salida = [];
    while (cantidad > 0) {
      let t = 2 ** Math.floor(Math.log2(cantidad));
      while (inicio % t) t /= 2;
      salida.push(`${ip4Texto(inicio)}/${32 - Math.log2(t)}`);
      inicio += t; cantidad -= t;
    }
    return salida;
  };

  // Formato: registro|país|tipo|inicio|valor|fecha|estado|id-organización
  const leer = texto => {
    const lineas = texto.split(/\r?\n/).filter(l => l && l[0] !== '#');
    const cab = lineas[0].split('|');
    if (cab[1] !== 'lacnic') throw new Error('El archivo no tiene el formato esperado');
    const filas = [];
    for (const l of lineas) {
      const [, pais, tipo, inicio, valor, fecha, estado, org] = l.split('|');
      if (estado === 'allocated' || estado === 'assigned')
        filas.push({ pais, tipo, inicio, valor: +valor, fecha, estado, org });
    }
    return { version: cab[2], filas };
  };

  const redes = f => f.tipo === 'ipv4' ? cidrs(ip4(f.inicio), f.valor)
    : f.tipo === 'ipv6' ? [`${f.inicio}/${f.valor}`]
    : Array.from({ length: f.valor }, (_, i) => `AS${+f.inicio + i}`);
  const clave = f => `${f.tipo}|${f.inicio}|${f.valor}`;
  const sumaV4 = filas => filas.reduce((s, f) => s + (f.tipo === 'ipv4' ? f.valor : 0), 0);

  const buscar = (filas, texto) => {
    const v4 = ip4(texto);
    if (v4 !== null) return { valida: true, fila: filas.find(f => {
      if (f.tipo !== 'ipv4') return false;
      const i = ip4(f.inicio); return v4 >= i && v4 < i + f.valor;
    }) };
    const v6 = ip6(texto);
    if (v6 !== null) return { valida: true, fila: filas.find(f =>
      f.tipo === 'ipv6' && (v6 >> BigInt(128 - f.valor)) === (ip6(f.inicio) >> BigInt(128 - f.valor))) };
    return { valida: false };
  };

  globalThis.Nucleo = { BASE, ip4, ip6, cidrs, leer, redes, clave, sumaV4, buscar };
})();
