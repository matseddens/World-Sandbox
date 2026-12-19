# World-Sandbox

Juego de estrategia y simulación para navegador, y motor sandbox de storytelling. Se puede jugar una campaña tomando las decisiones de una facción, o simular un escenario muchas veces, elegir su historia canon y llevarla a escena para rolear. Todos los usos comparten mapa, simulación y reglas.

## Modos de uso

- **Campaña.** El jugador toma las decisiones de su facción. Un director marca el ritmo de los acontecimientos y un narrador IA los cuenta.
- **Storytelling.** El escenario se simula muchas veces sin interfaz y cada corrida produce una historia distinta. El autor elige el canon por tramos y pone en escena situaciones que ocurrieron en el mapa para rolearlas. El roleo nace de la simulación, no del azar.
- **Sandbox.** Escenario editable con su propio mapa, facciones, reglas, eventos y objetivos opcionales. Puede jugarse, simularse en lote u observarse.

En todos los modos las decisiones usan los mismos comandos. Las toma el jugador o la política de cada facción, según sus rasgos.

World of Conflict, War of Dots y Dummynation son referencias de género para la vista estratégica y la conquista territorial. RimWorld es referencia para el narrador que dosifica los acontecimientos. El sistema de escenarios debe poder representar mundos de escalas distintas, desde una isla ficticia hasta una ucronía global inspirada en Operation Unthinkable o un mapa de fantasía como la Tierra Media. La isla es el primer escenario del proyecto.

## Cámara y presentación

Desde arriba se ve el mapa global con territorios, fronteras y asentamientos. Al acercarse, la cámara baja y presenta el terreno, los fondos y los edificios en 3D. Los personajes se dibujan como sprites 2D. El mapa y la escena local representan el mismo estado del mundo, así que el zoom conserva la ubicación y los cambios de la partida.

La estética es 3D de baja resolución con texturas pixeladas y personajes en sprites, al estilo PS1. Final Fantasy Tactics es referencia de estilo, no de contenido. Los sprites y las texturas se dibujan en Piskel; la guía está en [docs/RECURSOS.md](docs/RECURSOS.md). En el primer hito se comparó con una variante voxel con destrucción y quedó elegido PS1.

En modo storytelling, la escena local reproduce un momento del canon. No simula: pone en escena lo que la simulación ya resolvió.

## Director y narrador

El relato tiene dos capas.

| Capa | Qué hace | Dónde vive |
| --- | --- | --- |
| Director | Decide qué pasa y cuándo. Dosifica la tensión: una crisis después de una racha tranquila, un respiro después de una guerra. | Dentro de la simulación, con la semilla. Es determinista y funciona sin conexión. |
| Narrador IA | Cuenta lo que pasó, da voz a los personajes y propone giros. | Fuera de la simulación. Lee el estado exportado. |

La IA no decide eventos dentro de la simulación: así la misma semilla da siempre la misma historia y la partida funciona sola en el navegador. Más adelante, el director puede tener personalidades distintas sobre la misma simulación.

## Tecnología

| Pieza | Decisión |
| --- | --- |
| Interfaz y compilación | TypeScript, React y Vite |
| Mapa y escena local | Three.js |
| Simulación | TypeScript en un Web Worker, separado del renderizado. El mismo código corre en Node para las corridas en lote. |
| Escenarios y archivos de intercambio | JSON versionado |
| Guardado inicial | En el navegador, con opción de exportar |
| Distribución inicial | GitHub Pages sirve los archivos compilados desde el repositorio LiveDemos. La partida corre en el navegador. |
| Distribución futura | Evaluar una versión descargable cuando la versión web esté consolidada. |

La primera versión funciona del lado del navegador. Para una partida compartida en vivo o un mundo que sigue avanzando con el juego cerrado, se evaluará sumar un servidor.

## Narrador IA y Gippy

La primera integración es de solo lectura. **Exportar estado** genera un JSON que se puede compartir con Gippy del chat normal, Dots o GPT Work, según la capacidad de cada entorno para recibir archivos. El estado sale de la simulación directamente, sin OCR. Incluye versión del formato, fecha del mundo, facciones, población, territorios, recursos, relaciones, órdenes, el historial completo de eventos, un resumen por año y, en modo storytelling, el canon. A escala local, puede incluir información de lugares y personajes que ya existan en la simulación.

Cada exportación describe un momento de la partida. Para ponerse al día, el narrador recibe otra exportación. Una conexión en vivo queda para una etapa posterior. Si el narrador propone un giro, entra como una orden que el jugador acepta, y al aceptarla queda registrada en la historia.

## Primer escenario · La isla del muro

Dos barcos llegan a costas opuestas de una isla dividida por un muro. Durante 50 años, cada comunidad crece en su mitad según sus alimentos, población y construcciones, y responde a los acontecimientos que le tocan. Esas respuestas le dan rasgos propios, y cada comunidad tiene un líder con nombre. En el año 50 cae el muro y los rasgos acumulados definen cómo es el contacto. La campaña abre un conflicto. En sandbox se puede cambiar el año de la caída y decidir si el contacto empieza en guerra, en paz o con una tregua.

## Desarrollo

Demo publicada: [matseddens.github.io/LiveDemos/world-sandbox/](https://matseddens.github.io/LiveDemos/world-sandbox/).

Requiere Node 20.19 o posterior (Vite 8). `npm run simular` ejecuta TypeScript directo y necesita Node 22.18 o posterior.

```
npm install
npm run dev       # servidor de desarrollo en http://localhost:5173/
npm run build     # compilación estática en dist/
npm run preview   # sirve dist/ en http://localhost:4173/
npm test          # pruebas en Node (Vitest)
npm run lint      # Oxlint
npm run simular   # 100 historias y un informe para leer, en corridas/
npm run publicar -- <clon de LiveDemos>   # compila y copia la demo a world-sandbox/
```

`npm run simular` corre un escenario muchas veces sin abrir el juego y deja `corridas/<escenario>/informe.html`, más un JSON por semilla. La carpeta no se sube al repositorio.

```
npm run simular -- --escenario isla-del-muro --corridas 100 --hasta 50
npm run simular -- --semilla 7 --corridas 1
npm run simular -- --semilla 7 --corridas 1 --respuestas respuestas.json
```

Con una sola corrida el informe se llama `informe-semilla-7.html`. Con `--respuestas` todo va a `corridas/<escenario>-con-respuestas/`, así el original queda para comparar. `--respuestas` fija decisiones para repetir un mundo cambiando una sola cosa: `[{ "factionId": "oeste", "eventId": "sequia", "optionId": "ofrendar" }]`. Los textos, familias, rasgos y eventos se corrigen en los JSON de `src/scenarios/<escenario>/`, sin tocar código.

La demo se publica en el repositorio [LiveDemos](https://github.com/matseddens/LiveDemos), en la carpeta `world-sandbox/`. `npm run publicar` compila y reemplaza esa carpeta en un clon local; el commit y el push en LiveDemos se hacen a mano, después de revisar. La compilación usa rutas relativas, así funciona en cualquier carpeta.

## Documentación de implementación

- [Specs](docs/SPECS.md)
- [Blueprint técnico](docs/BLUEPRINT.md)
- [Módulos](docs/MODULOS.md)
- [Backlog](docs/BACKLOG.md)

## Plan de trabajo

| Hito | Entrega | Cómo comprobarlo |
| --- | --- | --- |
| 1. Demo visual | Isla, dos costas, muro, una aldea y transición de cámara. Estilo PS1, elegido tras compararlo con una variante voxel. | Abrir la demo en LiveDemos y pasar del mapa cenital a la aldea con edificios 3D y habitantes en sprites 2D. |
| 2. Partida completa | Simulación mensual de las dos comunidades, eventos con elecciones, rasgos, director, caída del muro y guardado | Seguir el crecimiento desde el desembarco hasta el año 50 y recargar para continuar desde el último guardado. |
| 3. Campaña y sandbox | Disputa territorial, objetivo de campaña y escenarios versionados cargados desde JSON | Jugar una campaña con objetivo e importar una variante de la isla con otro año de caída o condición de contacto. |
| 4. Motor de storytelling | Corridas en lote, comparador, canon por tramos y escena de un momento canon | Correr 100 historias, elegir un canon en dos tramos y ver en la escena local un momento de ese canon. |
| 5. Narrador IA | Estado, historial y canon exportados en JSON | Compartir el archivo con una Gippy y reconstruir qué pasó hasta el año 50 con los datos exportados. |

La primera versión queda completa cuando se puede jugar y retomar la campaña, cargar una variante del escenario, armar un canon y verlo en escena, y compartir lo ocurrido con el narrador sin OCR. El primer hito valida la transición visual entre el mapa y la aldea.
