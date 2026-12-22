// Pull con cambios sin commitear, contra repos git reales en una carpeta temporal.
const test = require('node:test');
const assert = require('node:assert');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('../lib/stashpull');

// mismo contrato que git() en extension.js
function git(cwd, args) {
  return new Promise((resolve) => {
    const env = Object.assign({}, process.env, { GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' });
    const child = cp.spawn('git', args, { cwd, env });
    let out = '', err = '';
    child.stdout.on('data', d => out += d.toString());
    child.stderr.on('data', d => err += d.toString());
    child.on('error', e => resolve({ code: -1, out: '', err: e.message }));
    child.on('close', code => resolve({ code, out: out.trim(), err: err.trim() }));
  });
}
async function ok(cwd, args) {
  const r = await git(cwd, args);
  assert.strictEqual(r.code, 0, `git ${args.join(' ')}: ${r.err}`);
  return r.out;
}
const write = (dir, f, txt) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), txt); };
const read = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8');

// origin (bare) + "yo" (clon con trabajo a medio hacer) + "otro" (sube cosas nuevas)
async function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brew-stash-'));
  const origin = path.join(root, 'origin.git'), me = path.join(root, 'me'), other = path.join(root, 'other');
  await ok(root, ['init', '--bare', '-b', 'main', origin]);
  for (const d of [me, other]) {
    await ok(root, ['clone', '-q', origin, d]);
    await ok(d, ['config', 'user.name', 'Test']);
    await ok(d, ['config', 'user.email', 'test@example.com']);
    await ok(d, ['config', 'commit.gpgsign', 'false']);
  }
  write(me, 'app.js', 'linea 1\nlinea 2\nlinea 3\n');
  write(me, 'README.md', 'hola\n');
  await ok(me, ['checkout', '-q', '-b', 'main']);
  await ok(me, ['add', '-A']);
  await ok(me, ['commit', '-q', '-m', 'inicio']);
  await ok(me, ['push', '-q', '-u', 'origin', 'main']);
  await ok(other, ['pull', '-q', 'origin', 'main']);
  await ok(other, ['checkout', '-q', 'main']);
  return { root, me, other, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
async function pushFromOther(other, files, msg) {
  for (const [f, txt] of Object.entries(files)) write(other, f, txt);
  await ok(other, ['add', '-A']);
  await ok(other, ['commit', '-q', '-m', msg]);
  await ok(other, ['push', '-q', 'origin', 'main']);
}
const pull = cwd => () => git(cwd, ['pull', '--no-rebase', 'origin', 'main']);
const stashCount = async cwd => (await git(cwd, ['stash', 'list'])).out.split('\n').filter(Boolean).length;

test('stashLabel es reconocible y fechado', () => {
  assert.strictEqual(S.stashLabel(new Date(2026, 11, 22, 9, 5, 7)),
    'brew: cambios guardados antes de Pull (2026-12-22 09:05:07)');
});

test('blockedUntracked lee los archivos nuevos que no se pudieron devolver', () => {
  assert.deepStrictEqual(S.blockedUntracked('notas.txt already exists, no checkout\nerror: could not restore untracked files from stash'), ['notas.txt']);
  assert.deepStrictEqual(S.blockedUntracked(''), []);
});

test('sin conflicto: guarda, trae lo nuevo y devuelve todo (modificados, en stage y nuevos)', async () => {
  const t = await setup();
  try {
    await pushFromOther(t.other, { 'README.md': 'hola\nnuevo del remoto\n' }, 'remoto');
    write(t.me, 'app.js', 'linea 1\nlinea 2 editada\nlinea 3\n');   // modificado sin stage
    write(t.me, 'nuevo.js', 'archivo nuevo\n');                      // sin trackear
    write(t.me, 'staged.js', 'en stage\n');
    await ok(t.me, ['add', 'staged.js']);                             // en stage

    const r = await S.pullWithStash(git, t.me, pull(t.me), 'brew: test');
    assert.strictEqual(r.skipped, false);
    assert.strictEqual(r.stashed, true);
    assert.strictEqual(r.pull.code, 0);
    assert.strictEqual(r.restored, true);
    assert.strictEqual(read(t.me, 'README.md'), 'hola\nnuevo del remoto\n');
    assert.strictEqual(read(t.me, 'app.js'), 'linea 1\nlinea 2 editada\nlinea 3\n');
    assert.strictEqual(read(t.me, 'nuevo.js'), 'archivo nuevo\n');
    const st = await ok(t.me, ['status', '--porcelain']);
    assert.match(st, /^A  staged\.js$/m);   // sigue en stage
    assert.match(st, /^ ?M app\.js$/m);   // (git() recorta el espacio inicial)
    assert.match(st, /^\?\? nuevo\.js$/m);
    assert.strictEqual(await stashCount(t.me), 0);   // el stash temporal se borro
  } finally { t.cleanup(); }
});

test('con conflicto: el pull entra, el stash queda guardado y se marcan los archivos', async () => {
  const t = await setup();
  try {
    await pushFromOther(t.other, { 'app.js': 'linea 1\nlinea 2 DEL REMOTO\nlinea 3\n' }, 'remoto toca app.js');
    write(t.me, 'app.js', 'linea 1\nlinea 2 MIA\nlinea 3\n');
    write(t.me, 'otro.js', 'tambien nuevo\n');

    const r = await S.pullWithStash(git, t.me, pull(t.me), 'brew: test');
    assert.strictEqual(r.pull.code, 0);
    assert.strictEqual(r.stashed, true);
    assert.strictEqual(r.restored, false);
    assert.deepStrictEqual(r.restore.files, ['app.js']);
    assert.deepStrictEqual(r.restore.unmerged, ['app.js']);
    assert.deepStrictEqual(r.restore.blocked, []);
    assert.strictEqual(r.restore.ref, 'stash@{0}');
    // lo nuevo del remoto llego
    assert.strictEqual((await ok(t.me, ['log', '-1', '--format=%s'])), 'remoto toca app.js');
    // el archivo queda con marcas de conflicto y con ambas versiones
    const app = read(t.me, 'app.js');
    assert.match(app, /<<<<<<<[\s\S]*DEL REMOTO[\s\S]*MIA[\s\S]*>>>>>>>/);
    // nada se pierde: el stash sigue y guarda mi version
    assert.strictEqual(await stashCount(t.me), 1);
    assert.match(await ok(t.me, ['stash', 'list']), /brew: test/);
    assert.strictEqual(await ok(t.me, ['show', 'stash@{0}:app.js']), 'linea 1\nlinea 2 MIA\nlinea 3');
  } finally { t.cleanup(); }
});

test('archivo nuevo con el mismo nombre que uno que llega: stash guardado, nada se pisa', async () => {
  const t = await setup();
  try {
    await pushFromOther(t.other, { 'notas.txt': 'notas del remoto\n' }, 'remoto agrega notas');
    write(t.me, 'notas.txt', 'mis notas\n');

    const r = await S.pullWithStash(git, t.me, pull(t.me), 'brew: test');
    assert.strictEqual(r.pull.code, 0);
    assert.strictEqual(r.restored, false);
    assert.deepStrictEqual(r.restore.files, ['notas.txt']);
    assert.deepStrictEqual(r.restore.blocked, ['notas.txt']);
    assert.deepStrictEqual(r.restore.unmerged, []);
    assert.strictEqual(read(t.me, 'notas.txt'), 'notas del remoto\n');
    assert.strictEqual(await stashCount(t.me), 1);
    // mi archivo sigue en la parte "sin trackear" del stash (tercer padre)
    assert.strictEqual(await ok(t.me, ['show', 'stash@{0}^3:notas.txt']), 'mis notas');
  } finally { t.cleanup(); }
});

test('repo limpio: no crea stash y hace el pull normal', async () => {
  const t = await setup();
  try {
    await pushFromOther(t.other, { 'README.md': 'hola\nmas\n' }, 'remoto');
    const r = await S.pullWithStash(git, t.me, pull(t.me), 'brew: test');
    assert.strictEqual(r.stashed, false);
    assert.strictEqual(r.pull.code, 0);
    assert.strictEqual(read(t.me, 'README.md'), 'hola\nmas\n');
    assert.strictEqual(await stashCount(t.me), 0);
  } finally { t.cleanup(); }
});

test('si el pull falla, los cambios vuelven igual y no queda stash', async () => {
  const t = await setup();
  try {
    write(t.me, 'app.js', 'linea 1\nlinea 2 editada\nlinea 3\n');
    write(t.me, 'nuevo.js', 'nuevo\n');
    const failing = () => git(t.me, ['pull', '--no-rebase', 'origin', 'rama-que-no-existe']);
    const r = await S.pullWithStash(git, t.me, failing, 'brew: test');
    assert.notStrictEqual(r.pull.code, 0);
    assert.strictEqual(r.restored, true);
    assert.strictEqual(read(t.me, 'app.js'), 'linea 1\nlinea 2 editada\nlinea 3\n');
    assert.strictEqual(read(t.me, 'nuevo.js'), 'nuevo\n');
    assert.strictEqual(await stashCount(t.me), 0);
  } finally { t.cleanup(); }
});

test('no toca otros stashes del usuario', async () => {
  const t = await setup();
  try {
    write(t.me, 'README.md', 'hola\nstash viejo\n');
    await ok(t.me, ['stash', 'push', '-m', 'mi stash viejo']);
    await pushFromOther(t.other, { 'app.js': 'linea 1\nlinea 2\nlinea 3\nlinea 4\n' }, 'remoto');
    write(t.me, 'nuevo.js', 'nuevo\n');
    const r = await S.pullWithStash(git, t.me, pull(t.me), 'brew: test');
    assert.strictEqual(r.restored, true);
    assert.strictEqual(read(t.me, 'nuevo.js'), 'nuevo\n');
    const list = await ok(t.me, ['stash', 'list']);
    assert.match(list, /mi stash viejo/);
    assert.doesNotMatch(list, /brew: test/);
  } finally { t.cleanup(); }
});

test('stashConflictMessage explica que no se perdio nada y que hacer', () => {
  const m1 = S.stashConflictMessage('web', 'brew: x', { ref: 'stash@{0}', unmerged: ['app.js'], blocked: [] });
  assert.match(m1, /web: lo nuevo lleg/);
  assert.match(m1, /No perdiste nada/);
  assert.match(m1, /brew: x/);
  assert.match(m1, /Chocan en app\.js: abre ese archivo/);
  assert.match(m1, /git stash drop 'stash@\{0\}'\./);
  const m2 = S.stashConflictMessage('web', 'brew: x', { ref: 'stash@{1}', unmerged: ['a', 'b', 'c', 'd', 'e'], blocked: ['notas.txt'] });
  assert.match(m2, /Chocan en a, b, c y 2 mas: abre esos archivos/);
  assert.match(m2, /notas\.txt ya lleg/);
  assert.match(m2, /git show 'stash@\{1\}\^3:notas\.txt'/);
  const m3 = S.stashConflictMessage('web', 'brew: x', { ref: null, unmerged: [], blocked: [] });
  assert.match(m3, /git stash list/);
  assert.match(S.stashConflictMessage('web', 'b', {}, false), /no se pudo traer lo nuevo/);
});
