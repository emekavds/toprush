# Servidor de TopRush

Usa Firebase (de Google): cuentas de Google, progreso guardado y tabla del torneo.

## Puesta en marcha (una vez, con tu cuenta de Google)

1. Entra en https://console.firebase.google.com y crea un proyecto llamado `toprush`. Google Analytics no hace falta. Deja el plan gratis (Spark).
2. **Authentication** > Comenzar > **Google** > Habilitar > Guardar.
3. **Firestore Database** > Crear base de datos > modo de producción > ubicación en Europa.
4. En Firestore, pestaña **Reglas**: borra lo que haya, pega entero `firestore.rules` y pulsa Publicar.
5. Configuración del proyecto (la rueda) > Tus apps > icono web `</>` > registra `toprush`. Copia el bloque `firebaseConfig`.
6. Pon ese bloque en `nube-config.js`, en lugar de `null`. No es secreto: lo que protege los datos son las reglas.
7. Cuando el juego tenga su dirección propia: Authentication > Configuración > **Dominios autorizados** > añade esa dirección.

## Dónde se aloja

La página de claude.ai no puede conectar con servidores de fuera. El juego necesita su propia dirección, por ejemplo GitHub Pages.

## Quitar a un tramposo

Firestore > `torneo` > número de la semana > `tiempos` > borra su documento.

## Para quien toque el código

- `nube.src.js` es la fuente de `nube.js`: `npm i firebase esbuild` y `npx esbuild servidor/nube.src.js --bundle --minify --outfile=nube.js`.
- Pruebas: `pruebas/guardado.js` (sin servidor) y `pruebas/servidor.js` (con el emulador de Firebase).
- El tiempo lo calcula el móvil: las reglas frenan tiempos imposibles, semanas cerradas y cambios en datos ajenos, pero no un tiempo falso creíble.
