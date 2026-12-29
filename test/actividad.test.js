// Tests del mapa de actividad. Se ejecutan con `node --test` (sin dependencias).
const test = require('node:test');
const assert = require('node:assert');
const A = require('../lib/actividad');

const c = (hash, fecha) => ({ hash, fecha });

test('lunesDe y desdeMapa: semanas de lunes a domingo', () => {
  assert.strictEqual(A.lunesDe('2026-12-29'), '2026-12-28');   // martes -> lunes
  assert.strictEqual(A.lunesDe('2026-12-28'), '2026-12-28');   // lunes
  assert.strictEqual(A.lunesDe('2027-01-03'), '2026-12-28');   // domingo -> lunes anterior
  assert.strictEqual(A.desdeMapa('2026-12-29', 12), '2026-10-12');
  assert.strictEqual(A.desdeMapa('2026-12-29', 1), '2026-12-28');
});

test('hoyLocal usa la fecha del equipo, no UTC', () => {
  assert.strictEqual(A.hoyLocal(new Date(2026, 11, 29, 23, 50)), '2026-12-29');
  assert.strictEqual(A.hoyLocal(new Date(2027, 0, 1, 0, 5)), '2027-01-01');
});

test('parseLog lee hash y fecha, ignora basura', () => {
  const out = 'abc1234 2026-12-29\nDEF5678abcd 2026-12-28\n\nwarning: algo\nzzz 2026-12-01\n';
  assert.deepStrictEqual(A.parseLog(out), [c('abc1234', '2026-12-29'), c('def5678abcd', '2026-12-28')]);
  assert.deepStrictEqual(A.parseLog(''), []);
  assert.deepStrictEqual(A.parseLog(undefined), []);
});

test('mapa: 12 columnas de 7 dias, del lunes inicial a la semana de hoy', () => {
  const a = A.agregarActividad([], [], '2026-12-29', 12);
  assert.strictEqual(a.columnas.length, 12);
  assert.ok(a.columnas.every(col => col.length === 7));
  assert.strictEqual(a.columnas[0][0].fecha, '2026-10-12');
  assert.strictEqual(a.columnas[11][1].fecha, '2026-12-29');
  assert.strictEqual(a.columnas[11][1].hoy, true);
  assert.strictEqual(a.columnas[11][2].futuro, true);   // miercoles 30, aun no llega
  assert.strictEqual(a.columnas[11][0].futuro, false);
  assert.strictEqual(a.total, 0);
  assert.strictEqual(a.racha, 0);
});

test('cuenta cada commit una vez aunque aparezca en dos repos', () => {
  const a = A.agregarActividad([c('aaa1111', '2026-12-29'), c('aaa1111', '2026-12-29'), c('bbb2222', '2026-12-29')], [], '2026-12-29', 12);
  assert.strictEqual(a.hoy, 2);
  assert.strictEqual(a.total, 2);
});

test('fuera del mapa no cuenta en el total', () => {
  const a = A.agregarActividad([c('aaa1111', '2026-01-01'), c('bbb2222', '2026-12-29')], [], '2026-12-29', 12);
  assert.strictEqual(a.total, 1);
});

test('racha: termina hoy, o ayer si hoy aun no hay commits', () => {
  const dias = ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'];
  const base = dias.map((f, i) => c('a' + i + 'aaaaa', f));
  const sinHoy = A.agregarActividad(base, [], '2026-12-29', 12);
  assert.strictEqual(sinHoy.racha, 4);
  assert.strictEqual(sinHoy.rachaPendienteHoy, true);
  const conHoy = A.agregarActividad([...base, c('fffffff', '2026-12-29')], [], '2026-12-29', 12);
  assert.strictEqual(conHoy.racha, 5);
  assert.strictEqual(conHoy.rachaPendienteHoy, false);
  const cortada = A.agregarActividad([c('aaaaaaa', '2026-12-26')], [], '2026-12-29', 12);
  assert.strictEqual(cortada.racha, 0);
});

test('marca los dias con commits sin subir', () => {
  const a = A.agregarActividad([c('aaaaaaa', '2026-12-28'), c('bbbbbbb', '2026-12-29'), c('ccccccc', '2026-12-29')], ['BBBBBBB', 'ccccccc'], '2026-12-29', 12);
  const hoy = a.columnas[11][1], ayer = a.columnas[11][0];
  assert.strictEqual(hoy.sinSubir, 2);
  assert.strictEqual(ayer.sinSubir, 0);
  assert.strictEqual(a.diasSinSubir, 1);
  assert.strictEqual(a.commitsSinSubir, 2);
});

test('niveles 0..4 relativos al dia mas activo', () => {
  assert.strictEqual(A.nivel(0, 10), 0);
  assert.strictEqual(A.nivel(1, 1), 4);
  assert.strictEqual(A.nivel(1, 10), 1);
  assert.strictEqual(A.nivel(5, 10), 2);
  assert.strictEqual(A.nivel(10, 10), 4);
});

test('etiqueta legible del dia', () => {
  assert.strictEqual(A.etiquetaDia('2026-12-29'), 'mar 29 dic');
  assert.strictEqual(A.etiquetaDia('2027-01-03'), 'dom 3 ene');
});
