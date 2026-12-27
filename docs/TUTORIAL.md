# Tutorial: el flujo de trabajo con Brew

Un recorrido paso a paso. La idea no es memorizar comandos, sino entender qué está pasando y qué botón usar en cada momento.

## El mapa

- **Check**: mira si hay novedades en el servidor. No toca tus archivos.
- **Pull**: trae lo nuevo a tu rama.
- **Commit**: guarda tus cambios en el historial local.
- **Push**: sube tus commits al remoto.

El orden habitual es **Check → trabajar → Commit → Push**. Cuando otra persona subió cambios: **Check → Pull**. El texto del asistente resume el estado y sugiere el siguiente paso.

## 0. Abrir el proyecto

1. Abre tu carpeta en VS Code (**File → Open Folder**).
2. Abre Brew desde la barra de estado o la barra de actividades.
3. Elige el proyecto en la lista.

Los repos que comparten carpeta (por ejemplo `tienda-api` y `tienda-web`) forman un proyecto y las acciones se aplican a todos los marcados.

## 1. Ver dónde estás (Check)

Mira la rama actual y usa **Check**. Hace un `fetch` y avisa si el servidor tiene commits que no tienes.

## 2. Traer lo nuevo (Pull)

- Si tienes cambios sin commitear, Brew los guarda con stash (incluidos los archivos nuevos), trae lo nuevo y los devuelve.
- Si chocan con lo que llegó, quedan a salvo en el stash y el panel indica qué archivos revisar. Elige qué queda entre las marcas `<<<<<<<` y `>>>>>>>` y después borra la copia con `git stash drop`.
- Si el pull mismo tiene conflicto, se aborta y tus cambios vuelven.

## 3. Guardar el trabajo (Commit)

Escribe el mensaje o usa **Sugerir** (✨), revísalo y usa **Commit**.

## 4. Subir (Push)

Si la rama es nueva, Brew crea el upstream. Si falla, el panel distingue entre problemas de credenciales (prueba `gh auth login`) y un remoto adelantado (haz Pull y reintenta).

## 5. Ramas

Cambia de rama con la lista, crea una con **+** y vuelve a la principal con **Ir a main**.

## El concepto clave: "ahead N"

Una rama no es una carpeta con tus cambios: es una etiqueta que apunta a un commit. "ahead 272" no significa que hiciste 272 commits, sino que tu rama local tiene 272 commits que su pareja remota (`origin/rama`) todavía no tiene. Es una comparación entre dos punteros.

Puede pasar cuando una rama vieja quedó atrás en el remoto y tu copia local avanzó junto con `main`. Si esos commits ya están en `origin/main`, Brew lo marca como **ya en main**. En ese caso no hagas Push: usa **Ir a main**. Cambiar de rama no borra ni modifica ninguna.

No borres por tu cuenta ramas de otras personas.
