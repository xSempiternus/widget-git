# Brew

![Panel de Brew: cambios, sugerencia de commit y commits listos para subir](docs/capturas.png)

**Un panel de git tipo cafetería para VS Code.** Check, pull, commit, push y cambio de rama en uno o varios repos a la vez, sin salir de la barra lateral. Incluye un asistente que dice qué conviene hacer según el estado real.

> **English summary.** Brew is a small VS Code sidebar to check, pull, commit, push and switch branches across several git repos at once, with a plain-language assistant and commit message suggestions. The interface is in Spanish. Install: download the `.vsix` from [Releases](https://github.com/xSempiternus/widget-git/releases) and run `code --install-extension git-arcade-2.10.0.vsix`. MIT licensed.

![Demostración: sugerir mensaje, commit y push](docs/demo.gif)

*Capturas con datos de ejemplo.*

## Instalación

Requisitos: VS Code 1.75 o superior y [git](https://git-scm.com/) disponible en el `PATH`.

1. Descarga `git-arcade-2.10.0.vsix` desde [Releases](https://github.com/xSempiternus/widget-git/releases).
2. En la carpeta de la descarga, ejecuta:

   ```
   code --install-extension git-arcade-2.10.0.vsix
   ```

   Después recarga la ventana (`Ctrl+Shift+P` → *Developer: Reload Window*).

Si antes copiaste la extensión a mano en `~/.vscode/extensions/git-arcade`, borra esa carpeta para no tener dos paneles.

## Uso

1. Abre Brew desde el icono de la barra de actividades o desde **Brew** en la barra de estado.
2. Elige un proyecto en la lista.
3. Usa los botones:

| Botón | Qué hace |
|---|---|
| **Check** | `git fetch --all --prune`, cuenta los commits pendientes y simula el pull para decirte si chocaría con tu trabajo. No modifica tus archivos. |
| **Pull** | Trae tu rama actual. Si la simulación ve choque, te pregunta antes. Si hay cambios sin commitear, los guarda con `git stash`, hace el pull y los devuelve; si chocan, quedan a salvo en el stash. |
| **Commit** | Commitea lo que esté en stage; si no hay nada, hace `git add -A` antes. |
| **Push** | `git push`; crea el upstream si falta. |
| **Sugerir** (✨) | Propone un mensaje a partir del diff, con el modelo de IA del editor si tienes uno, o con un generador local. |
| **+** | Crea una rama nueva en los repos del proyecto. |
| **Ir a main** | Vuelve a la rama principal. |

### Aviso antes del pull

Después del fetch, Brew simula la mezcla con `git merge-tree` (git 2.38 o superior) contra lo que Pull traería, contando tus cambios sin commitear, sin tocar tus archivos, el stage ni el stash. Check te dice si entra limpio o en qué archivos chocaría, y Pull te pregunta antes de traerlo: **Pull igual** o **Saltar este repo**. También avisa si llega un archivo con el mismo nombre que uno nuevo tuyo.

### Tu actividad

Debajo de los botones, un mapa de las últimas 12 semanas con tus commits en todos los repos que Brew escanea (autor = el `user.email` de cada repo; cada commit cuenta una vez). Muestra tu racha de días seguidos, los commits de hoy y el total. Los días con commits que todavía no están en ningún remoto salen con borde naranjo: GitHub no los cuenta en tu gráfico hasta que hagas Push. Se actualiza al abrir el panel, tras Commit y Push, y con el botón de actualizar.

Además: diff de cada archivo con un clic, casillas para elegir repos en proyectos con varios, actualización en vivo del estado, ventana flotante y fondo personalizable.

Hay un recorrido paso a paso en [docs/TUTORIAL.md](docs/TUTORIAL.md).

### Qué carpetas revisa

Brew busca repos en `gitArcade.rootPath`. Si está vacío usa `~/Documents/PROJECTS` y, si esa carpeta no existe, las carpetas abiertas en VS Code. Los repos que comparten carpeta se agrupan en un proyecto.

## Configuración

| Ajuste | Por defecto | Descripción |
|---|---|---|
| `gitArcade.rootPath` | `""` | Carpeta principal a escanear. |
| `gitArcade.extraPaths` | `[]` | Carpetas adicionales. |
| `gitArcade.scanDepth` | `4` | Profundidad máxima de búsqueda. |
| `gitArcade.mainBranch` | `""` | Rama principal; vacío la detecta. |
| `gitArcade.showActivity` | `true` | Mostrar la sección «Tu actividad». |
| `gitArcade.aiCommit` | `true` | Usar el modelo de IA del editor para sugerir mensajes. |
| `gitArcade.commitLanguage` | `auto` | `auto`, `es` o `en`. |
| `gitArcade.conventionalCommits` | `auto` | `auto`, `always` o `never`. |
| `gitArcade.backgroundImage` | `""` | Imagen propia para el fondo. |
| `gitArcade.backgroundOpacity` | `0.1` | Intensidad del fondo, de 0 a 1. |

## Privacidad

Brew ejecuta `git` en tu equipo y no tiene telemetría. La única excepción al trabajo local, además de los comandos git contra tus remotos, es **Sugerir**: si tienes un modelo de IA en el editor, le envía la lista de archivos, parte del diff y asuntos de commits recientes. Desactívalo con `gitArcade.aiCommit`.

## Límites

- La interfaz está solo en español.
- No resuelve conflictos ni reemplaza el control de código fuente de VS Code: no hay historial, rebase ni stage por líneas.
- El aviso antes del pull necesita git 2.38 o superior; con uno más antiguo, Brew lo dice y sigue sin simular.
- El push y el pull usan el remoto `origin` y las credenciales que ya tenga tu git.
- Probado en Windows; no verificado en macOS ni Linux.

## Desarrollo

```
npm test
npx @vscode/vsce package
```

## Licencia

[MIT](LICENSE). Las fuentes incluidas tienen licencia propia: ver [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
