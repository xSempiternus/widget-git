# Changelog

Todos los cambios notables de este proyecto se documentan aquí.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el proyecto usa [Versionado Semántico](https://semver.org/lang/es/).

## [2.11.0] - 2026-12-30

### Añadido
- **Aviso de conflicto antes del pull**: tras el fetch, Brew simula la mezcla con
  `git merge-tree` sin tocar tus archivos, el stage ni el stash, contando lo que tienes sin
  commitear. Check dice si lo nuevo entra limpio o en qué archivos chocaría, y la mascota lo
  repite al final. Pull pregunta antes de traerlo: «Pull igual» o «Saltar este repo».
  También avisa si llega un archivo con el mismo nombre que uno nuevo tuyo. Requiere git 2.38
  o superior; con uno más antiguo lo dice y sigue como antes.

### Cambiado
- Check ya no se salta los repos con cambios sin commitear: el fetch no los toca y es justo
  ahí donde importa saber si lo nuevo va a chocar.

## [2.10.0] - 2026-12-29

### Añadido
- **Tu actividad**: mapa de las últimas 12 semanas con tus commits en todos los repos escaneados,
  racha de días seguidos, commits de hoy y total. Los días con commits que no están en ningún
  remoto salen con borde naranjo y un aviso para hacer Push, porque GitHub todavía no los cuenta.
  Se puede ocultar con `gitArcade.showActivity`.

## [2.9.0] - 2026-12-27

### Añadido
- Paquete `.vsix` instalable, icono, capturas y avisos de licencias de terceros.
- Sin `rootPath` ni carpeta `~/Documents/PROJECTS`, se escanean las carpetas abiertas en VS Code.

### Cambiado
- El fondo por defecto es una ilustración propia en SVG.
- Los comandos aparecen como *Brew: ...* y el identificador del editor pasa a `xSempiternus`.

### Corregido
- La sugerencia de commit ya no recorta el nombre del primer archivo modificado ni lo trata como
  preparado en stage.

## [2.8.0] - 2026-12-22

### Añadido
- **Pull con trabajo a medio hacer**: Pull ya no se salta los repos con cambios sin commitear.
  Guarda los cambios (`git stash --include-untracked`), trae lo nuevo y los devuelve, con lo
  que estaba en stage todavía en stage. Si al devolverlos algo choca, el stash no se borra
  (nada se pierde) y la mascota avisa al final qué archivos revisar y cómo borrar la copia.
  Si el pull falla, los cambios vuelven igual. Otros stashes del usuario no se tocan.

## [2.7.0] - 2026-10-21

### Añadido
- **Sugerencia de commit más fina**: prioriza código sobre docs/config al recortar el diff,
  detecta idioma y Conventional Commits del historial (ajustes `gitArcade.aiCommit`,
  `gitArcade.commitLanguage`, `gitArcade.conventionalCommits`), describe y commitea solo lo
  que está en stage si hay algo, y pide confirmación antes de pisar un mensaje escrito a mano.

### Corregido
- **Agrupación de proyectos**: las carpetas de categoría (`02_Clientes`, `03_Startups-Propios`)
  ya no juntan repos sin relación en un solo proyecto.
- Un repo solo en su carpeta aparece con su nombre (`postres`) y no con el de la carpeta
  (`estudio`); al elegirlo se abre el repo, no la carpeta padre.
- Dos proyectos con el mismo nombre se desambiguan con la carpeta padre (`web (x)`), en vez
  de que uno tape al otro.
- La selección automática por carpeta del workspace corre solo al arrancar; cambiar de pestaña
  ya no cambia de proyecto.

## [2.6.0] - 2026-07-24

### Añadido
- **Fondo del panel personalizable**: icono de imagen en la cabecera que abre un popover
  con un **slider de intensidad** y botones para **elegir una imagen** propia o **restaurar**
  la de por defecto.
- Comando *GIT ARCADE: Cambiar fondo del panel* con un menú y **vista previa en vivo** de la
  intensidad (Apagado → Visible), más *GIT ARCADE: Restaurar fondo por defecto*.
- Ajustes `gitArcade.backgroundImage` (ruta) y `gitArcade.backgroundOpacity` (0–1). El fondo se
  aplica en caliente y se sincroniza entre la vista fijada y la ventana flotante.
- Licencia **MIT** y este CHANGELOG.

### Cambiado
- La imagen de fondo por defecto se lee en tiempo de ejecución desde `media/background.jpg`
  (antes iba pre-embebida en un CSS generado de ~300 KB).

## [2.5.0] - 2026-07-24

### Añadido
- **Sugerencia de commit con IA**: usa el modelo del editor (VSCode Language Model API) si hay
  un proveedor instalado (Copilot, Claude, etc.), con **fallback** al generador heurístico offline.
- Verificación de identidad git (`user.name`/`user.email`) antes de commitear, con opción de
  configurarla al vuelo.

### Seguridad
- **CSP** en el webview (solo `data:` e inline) y escape de nombres de rama/repo en el estado y
  en el asistente.
- Al cancelar, se limpia un `.git/index.lock` huérfano tras matar un git a mitad de commit/pull.

### Cambiado
- Rendimiento: caché de la rama principal por repo e invalidación de proyectos con TTL (aparecen
  repos nuevos sin re-escaneo manual).

## [2.4.0] - 2026-07-24

### Añadido
- **Estado en vivo**: el panel refresca los cambios "sin commitear" al guardar, crear, borrar o
  renombrar archivos (desde VS Code o la terminal).
- **Ver diff**: clic en un archivo de la lista abre su diff nativo (HEAD ↔ tu versión).
- **Selección por repo**: en proyectos multi-repo, un checkbox por repo elige a cuáles aplicar
  Check / Pull / Commit / Push.

### Cambiado
- Rutas por defecto sin datos personales (`os.homedir()`), pensando en un repo público.

## [2.2.0] - 2026-07-04

### Añadido
- Sincronización bidireccional con VS Code: cambio de rama refleja `git.refresh`,
  `fs.watch` sobre `.git/HEAD` para cambios externos, y auto-selección de proyecto.
- Ventana flotante (popout) para mantener el panel siempre encima.
- Sugeridor de mensajes de commit basado en el diff real.
