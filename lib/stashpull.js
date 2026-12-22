// Pull con trabajo a medio hacer: guarda los cambios (stash, incluidos archivos nuevos),
// trae lo nuevo y los devuelve. Si al devolverlos algo choca, el stash NO se borra:
// nada se pierde y el que llama avisa al usuario.
//
// Todo recibe `git(cwd, args) -> Promise<{ code, out, err }>` inyectado, para poder
// probarlo contra repos reales en una carpeta temporal sin VS Code.

// Etiqueta unica del stash, para reconocerlo entre otros stashes del usuario.
function stashLabel(now) {
  const d = now || new Date();
  const p = n => String(n).padStart(2, '0');
  return `brew: cambios guardados antes de Pull (${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())})`;
}

async function stashTop(git, cwd) {
  const r = await git(cwd, ['rev-parse', '--verify', '--quiet', 'refs/stash']);
  return r.code === 0 ? r.out : '';
}

// Guarda tracked + untracked. Devuelve { ok, sha } o { ok:false, err }.
async function stashSave(git, cwd, label) {
  const before = await stashTop(git, cwd);
  const r = await git(cwd, ['stash', 'push', '--include-untracked', '-m', label]);
  const after = await stashTop(git, cwd);
  if (r.code !== 0 || !after || after === before) return { ok: false, err: r.err || r.out || 'git stash fallo' };
  return { ok: true, sha: after };
}

// Posicion actual (stash@{n}) de un stash por su SHA: puede moverse si se crean otros.
async function stashRefFor(git, cwd, sha) {
  const list = (await git(cwd, ['stash', 'list', '--format=%H'])).out.split('\n').map(s => s.trim());
  const i = list.indexOf(sha);
  return i < 0 ? null : `stash@{${i}}`;
}

async function unmergedFiles(git, cwd) {
  return (await git(cwd, ['diff', '--name-only', '--diff-filter=U'])).out.split('\n').filter(Boolean);
}

// Archivos nuevos que no se pudieron devolver porque el pull trajo uno con el mismo nombre.
function blockedUntracked(errText) {
  return (errText || '').split('\n')
    .map(l => (l.match(/^(.+?) already exists, no checkout/) || [])[1])
    .filter(Boolean);
}

// Devuelve el stash. Solo lo borra si se aplico completo.
// Resultado: { ok:true } | { ok:false, files, unmerged, blocked, ref, err }
//   unmerged = archivos con marcas de conflicto; blocked = archivos nuevos que no se pudieron
//   devolver porque llego uno con el mismo nombre (tu version sigue en el stash).
async function stashRestore(git, cwd, sha) {
  const ref = await stashRefFor(git, cwd, sha);
  if (!ref) return { ok: false, files: [], unmerged: [], blocked: [], ref: null, err: 'no se encontro el stash guardado' };
  let r = await git(cwd, ['stash', 'apply', '--index', ref]);
  // "--index" falla sin tocar nada si lo que estaba en stage no encaja: reintenta sin el.
  if (r.code !== 0 && /--index/.test(r.err) && (await unmergedFiles(git, cwd)).length === 0) {
    r = await git(cwd, ['stash', 'apply', ref]);
  }
  if (r.code === 0) {
    await git(cwd, ['stash', 'drop', ref]);
    return { ok: true };
  }
  const unmerged = await unmergedFiles(git, cwd);
  const blocked = blockedUntracked(r.err);
  const files = [...new Set([...unmerged, ...blocked])];
  return { ok: false, files, unmerged, blocked, ref, err: r.err || r.out };
}

// Flujo completo. `doPull()` ejecuta el pull; si falla se aborta el merge y se devuelven
// los cambios igual. Resultado:
//   { skipped, stashed, pull, restored, restore, stashErr }
async function pullWithStash(git, cwd, doPull, label) {
  const dirty = (await git(cwd, ['status', '--porcelain'])).out;
  let sha = null;
  if (dirty) {
    const s = await stashSave(git, cwd, label || stashLabel());
    if (!s.ok) return { skipped: true, stashed: false, stashErr: s.err };
    sha = s.sha;
  }
  const pull = await doPull();
  if (pull.code !== 0) await git(cwd, ['merge', '--abort']);
  if (!sha) return { skipped: false, stashed: false, pull, restored: false };
  const restore = await stashRestore(git, cwd, sha);
  return { skipped: false, stashed: true, pull, restored: restore.ok, restore };
}

// Lo que dice la mascota cuando los cambios no se pudieron devolver solos (texto plano).
function list(names) {
  const u = [...new Set(names)];
  if (u.length <= 3) return u.length > 1 ? u.slice(0, -1).join(', ') + ' y ' + u[u.length - 1] : (u[0] || '');
  return u.slice(0, 3).join(', ') + ` y ${u.length - 3} mas`;
}
// `pulled` = el pull entro bien. Las refs van entre comillas simples: PowerShell (terminal
// por defecto de VS Code en Windows) se come las llaves de stash@{0} si van sueltas.
function stashConflictMessage(repoName, label, restore, pulled) {
  const r = restore || {};
  const ref = r.ref || 'stash@{0}';
  const head = pulled === false
    ? `\u2615 ${repoName}: no se pudo traer lo nuevo y tampoco pude devolver tus cambios solos.`
    : `\u2615 ${repoName}: lo nuevo lleg\u00f3, pero no pude devolver todos tus cambios.`;
  const safe = `No perdiste nada: hay una copia en el stash \u201c${label}\u201d (${ref}).`;
  const parts = [head, safe];
  if (r.unmerged && r.unmerged.length)
    parts.push(`Chocan en ${list(r.unmerged)}: abre ${r.unmerged.length > 1 ? 'esos archivos' : 'ese archivo'}, elige qu\u00e9 queda entre las marcas <<<<<<< y >>>>>>>, y luego borra la copia con: git stash drop '${ref}'.`);
  if (r.blocked && r.blocked.length)
    parts.push(`${list(r.blocked)} ya ${r.blocked.length > 1 ? 'llegaron' : 'lleg\u00f3'} desde el remoto con el mismo nombre; tu versi\u00f3n sigue en la copia: git show '${ref}^3:${r.blocked[0]}'.`);
  if (!(r.unmerged && r.unmerged.length) && !(r.blocked && r.blocked.length))
    parts.push('M\u00edrala con: git stash list.');
  return parts.join(' ');
}

module.exports = { stashConflictMessage, stashLabel, stashSave, stashRestore, stashRefFor, unmergedFiles, blockedUntracked, pullWithStash };
