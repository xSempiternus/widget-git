// Prevision del pull: dice si lo nuevo del remoto va a chocar con tu trabajo ANTES de traerlo.
//
// Simula la mezcla con `git merge-tree --write-tree` (git 2.38+), que calcula el resultado sin
// tocar el directorio de trabajo, el indice ni HEAD. Los cambios sin commitear entran en la
// simulacion con `git stash create`: arma el commit del estado actual (como lo haria Pull al
// guardarlos) pero no lo agrega a la lista de stashes ni toca tus archivos.
//
// Ambos comandos escriben objetos sueltos en .git/objects; nada los referencia y `git gc` los
// limpia solo. Por eso la prevision corre solo en Check y Pull, no en cada refresco del panel.
//
// Todo recibe `git(cwd, args) -> Promise<{ code, out, err }>` inyectado, igual que stashpull.js,
// para probarlo contra repos reales en una carpeta temporal sin VS Code.

const lines = s => (s || '').split('\n').map(l => l.trim()).filter(Boolean);

async function count(git, cwd, range) {
  return parseInt((await git(cwd, ['rev-list', '--count', range])).out || '0', 10) || 0;
}

// Resultado:
//   { behind, checked, conflicts, blocked, includesDirty, reason }
//   checked=false con reason: 'al-dia' (nada que traer), 'sin-soporte' (git < 2.38),
//     'stash' (no se pudo armar el estado sin commitear, p. ej. un merge a medias) o 'error'.
//   conflicts = archivos que quedarian con marcas de conflicto.
//   blocked   = archivos nuevos tuyos (sin seguimiento) con el mismo nombre que uno que llega.
async function predictPull(git, cwd, upRef) {
  const base = { behind: 0, checked: false, conflicts: [], blocked: [], includesDirty: false, reason: '' };
  const behind = await count(git, cwd, `HEAD..${upRef}`);
  if (behind <= 0) return { ...base, reason: 'al-dia' };

  let ours = 'HEAD', includesDirty = false;
  if ((await git(cwd, ['status', '--porcelain', '--untracked-files=no'])).out) {
    const s = await git(cwd, ['stash', 'create']);
    if (s.code !== 0) return { ...base, behind, reason: 'stash' };
    if (s.out.trim()) { ours = s.out.trim(); includesDirty = true; }
  }

  const m = await git(cwd, ['merge-tree', '--write-tree', '--name-only', '--no-messages', ours, upRef]);
  // 0 = mezcla limpia, 1 = con conflictos. Otro codigo (129 en git viejo: no conoce --write-tree)
  // significa que no se pudo simular, no que este limpio.
  if (m.code !== 0 && m.code !== 1) {
    const viejo = /usage|unknown option|write-tree/i.test(m.err || m.out);
    return { ...base, behind, includesDirty, reason: viejo ? 'sin-soporte' : 'error' };
  }
  // Primera linea: el arbol resultante. Luego, con --name-only, un archivo en conflicto por linea.
  const conflicts = m.code === 1 ? [...new Set(lines(m.out).slice(1))] : [];

  const untracked = new Set(lines((await git(cwd, ['ls-files', '--others', '--exclude-standard'])).out));
  const blocked = untracked.size
    ? lines((await git(cwd, ['diff', '--name-only', '--diff-filter=A', `HEAD...${upRef}`])).out).filter(f => untracked.has(f))
    : [];

  return { behind, checked: true, conflicts, blocked, includesDirty, reason: '' };
}

function list(names) {
  const u = [...new Set(names)];
  if (u.length <= 3) return u.length > 1 ? u.slice(0, -1).join(', ') + ' y ' + u[u.length - 1] : (u[0] || '');
  return u.slice(0, 3).join(', ') + ` y ${u.length - 3} m\u00e1s`;
}

const choca = p => p.checked && (p.conflicts.length > 0 || p.blocked.length > 0);

// Lo que dice la mascota cuando la simulacion ve choque (texto plano), o '' si no hay nada que decir.
function previewMessage(repoName, p) {
  if (!choca(p)) return '';
  const parts = [`\u2615 ${repoName}: simul\u00e9 el pull y lo nuevo va a chocar con tu trabajo.`];
  if (p.conflicts.length) {
    const tuyo = p.includesDirty ? 'tu trabajo (contando lo que no has commiteado)' : 'tus commits';
    parts.push(`${list(p.conflicts)} ${p.conflicts.length > 1 ? 'cambian' : 'cambia'} en ${tuyo} y en el remoto a la vez.`);
  }
  if (p.blocked.length)
    parts.push(`${list(p.blocked)} ${p.blocked.length > 1 ? 'llegan' : 'llega'} del remoto con el mismo nombre que ${p.blocked.length > 1 ? 'archivos nuevos tuyos' : 'un archivo nuevo tuyo'}.`);
  parts.push('Si haces Pull, Brew guarda tus cambios en el stash y te deja resolverlo sin perder nada.');
  return parts.join(' ');
}

// Linea corta para el log del Check/Pull.
function previewLog(p) {
  if (!p.checked) {
    if (p.reason === 'sin-soporte') return 'no pude simular el pull (necesita git 2.38 o superior)';
    if (p.reason === 'stash') return 'no pude simular el pull: hay un merge o rebase a medias';
    if (p.reason === 'error') return 'no pude simular el pull';
    return '';
  }
  if (!choca(p)) return `simul\u00e9 el pull: entra limpio${p.includesDirty ? ', incluidos tus cambios sin commitear' : ''}`;
  const n = p.conflicts.length + p.blocked.length;
  return `simul\u00e9 el pull: chocar\u00eda en ${n} archivo(s): ${list([...p.conflicts, ...p.blocked])}`;
}

module.exports = { predictPull, previewMessage, previewLog, hasClash: choca };
