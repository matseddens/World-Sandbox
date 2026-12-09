# World-Sandbox

Juego de estrategia y simulación para navegador. Permite jugar campañas con objetivos o crear escenarios para rolear, intervenir y observar cómo evoluciona el mundo. Ambos modos comparten mapa, simulación y reglas.

## Modos de juego

- **Campaña.** Escenario preparado con facciones, situación inicial, eventos y condiciones de victoria.
- **Sandbox.** Escenario editable con su propio mapa, facciones, reglas, eventos y objetivos opcionales. Puede jugarse, observarse o usarse como marco para una sesión de rol.

World of Conflict, War of Dots y Dummynation son referencias de género para la vista estratégica y la conquista territorial. El sistema de escenarios debe poder representar mundos de escalas distintas, desde una isla ficticia hasta una ucronía global inspirada en Operation Unthinkable o un mapa de fantasía como la Tierra Media. La isla es el primer escenario del proyecto.

## Cámara y presentación

Desde arriba se ve el mapa global con territorios, fronteras y asentamientos. Al acercarse, la cámara baja y presenta el terreno, los fondos y los edificios en 3D. Los personajes se dibujan como sprites 2D. El mapa y la escena local representan el mismo estado del mundo, así que el zoom conserva la ubicación y los cambios de la partida.

## Tecnología

| Pieza | Decisión |
| --- | --- |
| Interfaz y compilación | TypeScript, React y Vite |
| Mapa y escena local | Three.js |
| Simulación | TypeScript en un Web Worker, separado del renderizado |
| Escenarios y archivos de intercambio | JSON versionado |
| Guardado inicial | En el navegador, con opción de exportar |
| Distribución inicial | GitHub Pages sirve los archivos compilados. La partida corre en el navegador. |
| Distribución futura | Evaluar una versión descargable cuando la versión web esté consolidada. |

La primera versión funciona del lado del navegador. Para una partida compartida en vivo o un mundo que sigue avanzando con el juego cerrado, se evaluará sumar un servidor.

## Estado del juego para Gippy

La primera integración es de solo lectura. **Exportar estado** genera un JSON que se puede compartir con Gippy del chat normal, Dots o GPT Work, según la capacidad de cada entorno para recibir archivos. El estado sale de la simulación directamente, sin OCR. Incluye versión del formato, fecha del mundo, facciones, población, territorios, recursos, relaciones, órdenes, el historial completo de eventos y un resumen por año. A escala local, puede incluir información de lugares y personajes que ya existan en la simulación.

Cada exportación describe un momento de la partida. Para ponerse al día, Gippy recibe otra exportación. Una conexión en vivo queda para una etapa posterior. Si más adelante Gippy propone órdenes, la consulta seguirá siendo de solo lectura y las órdenes requerirán aceptación del jugador.

## Primer escenario · La isla del muro

Dos barcos llegan a costas opuestas de una isla dividida por un muro. Durante 50 años, cada comunidad crece en su mitad según sus alimentos, población y construcciones. En el año 50 cae el muro. La campaña abre un conflicto. En sandbox se puede cambiar el año de la caída y decidir si el contacto empieza en guerra, en paz o con una tregua.

## Documentación de implementación

- [Specs](docs/SPECS.md)
- [Blueprint técnico](docs/BLUEPRINT.md)
- [Módulos](docs/MODULOS.md)
- [Backlog](docs/BACKLOG.md)

## Plan de trabajo

| Hito | Entrega | Cómo comprobarlo |
| --- | --- | --- |
| 1. Demo visual | Isla, dos costas, muro, una aldea y transición de cámara | Abrir la demo en Pages y pasar del mapa cenital a la aldea con edificios 3D y habitantes en sprites 2D. |
| 2. Partida completa | Simulación de las dos comunidades, pausa, velocidad, avance por años, caída del muro y guardado | Seguir el crecimiento desde el desembarco hasta el año 50 y recargar para continuar desde el último guardado. |
| 3. Campaña y sandbox | Escenarios versionados con mapa, facciones, reglas, eventos y objetivos. Carga desde JSON. | Jugar una campaña con objetivo e importar una variante de la isla con otro año de caída o condición de contacto. |
| 4. Exportación para Gippy | Estado y eventos de la partida en JSON | Compartir el archivo con una Gippy y reconstruir qué pasó hasta el año 50 con los datos exportados. |

La primera versión queda completa cuando se puede jugar y retomar la campaña, cargar una variante del escenario y compartir lo ocurrido con Gippy sin OCR. El primer hito valida la transición visual entre el mapa y la aldea.
