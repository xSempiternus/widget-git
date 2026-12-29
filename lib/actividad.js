// Actividad: mapa de commits de las ultimas semanas, racha y commits de hoy.
// Logica pura (sin vscode ni git) para poder testearla con `node --test`.

const DIA_MS = 86400000;
const DIAS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// 'YYYY-MM-DD' <-> fecha en UTC (solo se usa para contar dias, sin husos de por medio)
function aFecha(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); }
function aIso(f) { return f.toISOString().slice(0, 10); }
function sumarDias(iso, n) { return aIso(new Date(aFecha(iso).getTime() + n * DIA_MS)); }

// fecha local (la del equipo) en 'YYYY-MM-DD'
function hoyLocal(ahora) {
  const d = ahora || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Lunes de la semana de `iso` (semanas de lunes a domingo, como en Chile).
function lunesDe(iso) { const dow = aFecha(iso).getUTCDay(); return sumarDias(iso, -((dow + 6) % 7)); }

// Fecha desde la que hay que pedirle commits a git para cubrir el mapa.
function desdeMapa(hoyIso, semanas) { return sumarDias(lunesDe(hoyIso), -7 * (semanas - 1)); }

/**
 * Lee la salida de `git log --format="%H %ad" --date=format-local:%Y-%m-%d`.
 * Devuelve [{ hash, fecha }]. Ignora lineas que no calzan.
 */
function parseLog(out) {
  const r = [];
  for (const l of String(out || '').split('\n')) {
    const m = l.trim().match(/^([0-9a-f]{7,64})\s+(\d{4}-\d{2}-\d{2})$/i);
    if (m) r.push({ hash: m[1].toLowerCase(), fecha: m[2] });
  }
  return r;
}

// Nivel de color 0..4 relativo al dia mas activo (como el grafico de GitHub).
function nivel(n, max) {
  if (!n) return 0;
  if (max <= 1) return 4;
  return Math.min(4, Math.max(1, Math.ceil((4 * n) / max)));
}

function etiquetaDia(iso) {
  const f = aFecha(iso);
  return `${DIAS[f.getUTCDay()]} ${f.getUTCDate()} ${MESES[f.getUTCMonth()]}`;
}

/**
 * Agrega commits de varios repos en el mapa.
 * commits: [{ hash, fecha }] (pueden repetirse entre repos: se cuentan una vez por hash).
 * sinSubir: hashes que no estan en ningun remoto.
 * Devuelve columnas por semana (lunes a domingo), totales, commits de hoy y racha.
 */
function agregarActividad(commits, sinSubir, hoyIso, semanas) {
  semanas = semanas || 12;
  const pendientes = new Set([...(sinSubir || [])].map(h => String(h).toLowerCase()));
  const desde = desdeMapa(hoyIso, semanas);
  const porDia = new Map();
  const vistos = new Set();
  for (const c of commits || []) {
    if (!c || !c.fecha || vistos.has(c.hash)) continue;
    vistos.add(c.hash);
    const d = porDia.get(c.fecha) || { n: 0, sinSubir: 0 };
    d.n++;
    if (pendientes.has(c.hash)) d.sinSubir++;
    porDia.set(c.fecha, d);
  }

  let max = 0, total = 0, diasSinSubir = 0, commitsSinSubir = 0;
  for (let f = desde; f <= hoyIso; f = sumarDias(f, 1)) {
    const d = porDia.get(f);
    if (!d) continue;
    max = Math.max(max, d.n); total += d.n;
    if (d.sinSubir) { diasSinSubir++; commitsSinSubir += d.sinSubir; }
  }

  const columnas = [];
  for (let s = 0; s < semanas; s++) {
    const col = [];
    for (let k = 0; k < 7; k++) {
      const fecha = sumarDias(desde, 7 * s + k);
      const d = porDia.get(fecha) || { n: 0, sinSubir: 0 };
      col.push({ fecha, etiqueta: etiquetaDia(fecha), n: d.n, sinSubir: d.sinSubir, nivel: nivel(d.n, max), futuro: fecha > hoyIso, hoy: fecha === hoyIso });
    }
    columnas.push(col);
  }

  // Racha: dias seguidos con commits que terminan hoy; si hoy aun no hay, la de ayer sigue viva.
  const n = f => (porDia.get(f) || { n: 0 }).n;
  const hoy = n(hoyIso);
  let racha = 0;
  for (let f = hoy ? hoyIso : sumarDias(hoyIso, -1); n(f) > 0; f = sumarDias(f, -1)) racha++;

  return { semanas, desde, hasta: hoyIso, columnas, total, hoy, racha, rachaPendienteHoy: hoy === 0 && racha > 0, diasSinSubir, commitsSinSubir };
}

module.exports = { parseLog, agregarActividad, desdeMapa, lunesDe, hoyLocal, sumarDias, nivel, etiquetaDia };
