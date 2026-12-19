# Módulos y responsabilidades

Rutas propuestas para organizar la implementación.

| Módulo | Ruta | Posee | Depende de |
| --- | --- | --- | --- |
| Contratos | `src/contracts/` | Tipos y validadores de escenario, estado, guardado, corrida, canon, exportación y mensajes | Ningún módulo de juego |
| Datos del escenario | `src/scenarios/` | Un directorio por escenario, en JSON: la isla del muro y la estación, que existe para probar el motor | Contratos |
| Simulación | `src/simulation/` | Estado, generador aleatorio con semilla, comandos, economía, población, rasgos, disputas, daño, fronteras, contacto y evaluación de objetivos. Pruebas en Node junto al código. | Contratos |
| Director | `src/simulation/director/` | Tensión acumulada y elección de eventos | Contratos, simulación |
| Políticas de facción | `src/simulation/policy.ts` | Comandos de las facciones que no controla el jugador, según sus rasgos | Contratos, simulación |
| Worker | `src/worker/` | Bucle temporal, cola de comandos y publicación de instantáneas | Contratos, simulación |
| Corridas en lote | `src/batch/`, `scripts/simular.mjs` | Correr un mundo entero, agrupar corridas parecidas y armar el informe. `src/batch/` no toca el disco; los argumentos y los archivos son del comando. Faltan las señales de ordenamiento | Contratos, simulación |
| Canon | `src/canon/` | Tramos, puntos de corte, reproducción de la cadena y momentos para poner en escena | Contratos, simulación |
| Vista del mundo | `src/world-view/` | Terreno, cámara, capas estratégicas, edificios con daño, sprites, selección y puesta en escena de un momento canon | Contratos, Three.js |
| Persistencia | `src/persistence/` | Guardar y recuperar en el navegador, migrar guardados de versiones anteriores, importar escenarios y canon, descargar JSON | Contratos |
| Interfaz | `src/app/` | Menús, modos, controles de tiempo, eventos con opciones, objetivo, comparador de corridas, historial y manejo de errores | Worker, vista, persistencia, canon, datos |
| Publicación | `.github/workflows/` | Compilación y despliegue estático | Compilación de la app |

## Límites entre módulos

La simulación recibe datos y comandos. Puede ejecutarse sin React ni Three.js, en el Worker o en Node. El director y las políticas de facción son parte de la simulación y solo producen eventos y comandos. El contacto al caer el muro se procesa en la simulación, y la vista retira el muro a partir del nuevo estado. La interfaz traduce la selección a comandos. La puesta en escena de un momento canon lee un estado y no lo modifica. El contrato de exportación permite sumar otro canal de lectura, como el narrador IA, sin cambiar las reglas ni el renderizado.
