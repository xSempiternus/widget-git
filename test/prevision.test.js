// Prevision del pull, contra repos git reales en una carpeta temporal.
const test = require('node:test');
const assert = require('node:assert');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../lib/prevision');
const { pullWithStash } = require('../lib/stashpull');

// mismo contrato que git() en extension.js
function git(cwd, args) {
  return new Promise((resolve) => {
    const env = Object.assign({}, process.env, { GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' });
    const child = cp.spawn('git', args, { cwd, env });
    let out = '', err = '';
    child.stdout.on('data', d => out += d.toString());
    child.stderr.on('data', d => err += d.toString());
    child.on('error', e => resolve({ code: -1, out: '', err: e.message }));
    child.on('close', code => resolve({ code, out: out.trimEnd(), err: err.trim() }));
  });
}
async function ok(cwd, args) {
  const r = await git(cwd, args);
  assert.strictEqual(r.code, 0, `git ${args.join(' ')}: ${r.err}`);
  return r.out;
}
const write = (dir, f, txt) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), txt); };

// origin (bare) + "yo" (mi clon) + "otro" (sube cosas nuevas)
async function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brew-prev-'));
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
  return { me, other, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}
async function pushFromOther(other, files, msg) {
  for (const [f, txt] of Object.entries(files)) write(other, f, txt);
  await ok(other, ['add', '-A']);
  await ok(other, ['commit', '-q', '-m', msg]);
  await ok(other, ['push', '-q', 'origin', 'main']);
}
async function commitMine(me, files, msg) {
  for (const [f, txt] of Object.entries(files)) write(me, f, txt);
  await ok(me, ['add', '-A']);
  await ok(me, ['commit', '-q', '-m', msg]);
}
const fetch = me => ok(me, ['fetch', '-q', 'origin']);
const predict = me => P.predictPull(git, me, '@{u}');
const pull = cwd => () => git(cwd, ['pull', '--no-rebase', 'origin', 'main']);

// Todo lo que la simulacion no debe tocar.
async function foto(me) {
  return {
    head: await ok(me, ['rev-parse', 'HEAD']),
    status: await ok(me, ['status', '--porcelain', '--untracked-files=all']),
    staged: await ok(me, ['diff', '--cached']),
    stash: await ok(me, ['stash', 'list']),
    files: fs.readdirSync(me).sort().join(','),
  };
}

test('al dia: no simula nada', async () => {
  const t = await setup();
  try {
    await fetch(t.me);
    const p = await predict(t.me);
    assert.strictEqual(p.checked, false);
    assert.strictEqual(p.reason, 'al-dia');
    assert.strictEqual(P.previewLog(p), '');
  } finally { t.cleanup(); }
});

test('el remoto cambio otro archivo: entra limpio, y el pull real lo confirma', async () => {
  const t = await setup();
  try {
    await pushFromOther(t.other, { 'README.md': 'hola\nremoto\n' }, 'remoto');
    await commitMine(t.me, { 'app.js': 'linea 1\nmia\nlinea 3\n' }, 'mio');
    await fetch(t.me);
    const p = await predict(t.me);
    assert.deepStrictEqual([p.checked, p.behind, p.conflicts, p.blocked, p.includesDirty], [true, 1, [], [], false]);
    assert.strictEqual(P.hasClash(p), false);
    assert.match(P.previewLog(p), /entra limpio/);
    assert.strictEqual(P.previewMessage('repo', p), '');
    const real = await pullWithStash(git, t.me, pull(t.me), 'brew: test');
    assert.strictEqual(real.pull.code, 0);
  } finally { t.cleanup(); }
});

test('mis commits y el remoto tocan la misma linea: preve el conflicto, y el pull real lo confirma', async () => {
  const t = await setup();
  try {
    await pushFromOther(t.other, { 'app.js': 'linea 1\ndel remoto\nlinea 3\n' }, 'remoto');
    await commitMine(t.me, { 'app.js': 'linea 1\nmia\nlinea 3\n' }, 'mio');
    await fetch(t.me);
    const p = await predict(t.me);
    assert.deepStrictEqual([p.checked, p.conflicts, p.includesDirty], [true, ['app.js'], false]);
    assert.match(P.previewMessage('api', p), /^\u2615 api: simul\u00e9 el pull.*app\.js cambia en tus commits y en el remoto a la vez/);
    const real = await pullWithStash(git, t.me, pull(t.me), 'brew: test');
    assert.notStrictEqual(real.pull.code, 0);
  } finally { t.cleanup(); }
});

test('solo cambios sin commitear chocan: entran en la simulacion sin tocar nada', async () => {
  const t = await setup();
  try {
    await pushFromOther(t.other, { 'app.js': 'linea 1\ndel remoto\nlinea 3\n' }, 'remoto');
    write(t.me, 'app.js', 'linea 1\na medio hacer\nlinea 3\n');   // sin stage
    write(t.me, 'staged.js', 'en stage\n');
    await ok(t.me, ['add', 'staged.js']);                             // en stage
    write(t.me, 'suelto.txt', 'sin trackear\n');                      // sin trackear
    await fetch(t.me);

    const antes = await foto(t.me);
    const p = await predict(t.me);
    assert.deepStrictEqual(await foto(t.me), antes, 'la simulacion no debe tocar archivos, stage ni stash');
    assert.deepStrictEqual([p.checked, p.conflicts, p.includesDirty], [true, ['app.js'], true]);
    assert.match(P.previewMessage('api', p), /app\.js cambia en tu trabajo \(contando lo que no has commiteado\)/);

    // El pull real: el stash no se puede devolver solo en app.js.
    const real = await pullWithStash(git, t.me, pull(t.me), 'brew: test');
    assert.strictEqual(real.restored, false);
    assert.deepStrictEqual(real.restore.unmerged, ['app.js']);
  } finally { t.cleanup(); }
});

test('archivo nuevo tuyo con el mismo nombre que uno que llega: bloqueado', async () => {
  const t = await setup();
  try {
    await pushFromOther(t.other, { 'notas.txt': 'del remoto\n' }, 'remoto');
    write(t.me, 'notas.txt', 'mias\n');
    await fetch(t.me);
    const p = await predict(t.me);
    assert.deepStrictEqual([p.checked, p.conflicts, p.blocked], [true, [], ['notas.txt']]);
    assert.strictEqual(P.hasClash(p), true);
    assert.match(P.previewMessage('api', p), /notas\.txt llega del remoto con el mismo nombre que un archivo nuevo tuyo/);
    assert.match(P.previewLog(p), /chocar\u00eda en 1 archivo\(s\): notas\.txt/);
  } finally { t.cleanup(); }
});

test('cambios sin commitear en otro archivo: limpio y lo dice', async () => {
  const t = await setup();
  try {
    await pushFromOther(t.other, { 'README.md': 'hola\nremoto\n' }, 'remoto');
    write(t.me, 'app.js', 'linea 1\na medio hacer\nlinea 3\n');
    await fetch(t.me);
    const p = await predict(t.me);
    assert.deepStrictEqual([p.checked, p.conflicts, p.includesDirty], [true, [], true]);
    assert.match(P.previewLog(p), /incluidos tus cambios sin commitear/);
  } finally { t.cleanup(); }
});

test('git sin merge-tree --write-tree: lo dice en vez de suponer que esta limpio', async () => {
  const falso = async (cwd, args) => {
    if (args[0] === 'rev-list') return { code: 0, out: '2', err: '' };
    if (args[0] === 'status') return { code: 0, out: '', err: '' };
    if (args[0] === 'merge-tree') return { code: 129, out: '', err: 'usage: git merge-tree <base-tree> <branch1> <branch2>' };
    return { code: 0, out: '', err: '' };
  };
  const p = await P.predictPull(falso, '.', '@{u}');
  assert.deepStrictEqual([p.checked, p.reason, p.behind], [false, 'sin-soporte', 2]);
  assert.match(P.previewLog(p), /git 2\.38/);
  assert.strictEqual(P.hasClash(p), false);
});

test('la lista larga se resume', () => {
  const p = { checked: true, conflicts: ['a', 'b', 'c', 'd', 'e'], blocked: [], includesDirty: false };
  assert.match(P.previewMessage('r', p), /a, b, c y 2 m\u00e1s cambian en tus commits/);
});
