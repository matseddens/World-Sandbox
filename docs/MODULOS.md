# Módulos y responsabilidades

Rutas propuestas para organizar la implementación.

| Módulo | Ruta | Posee | Depende de |
| --- | --- | --- | --- |
| Contratos | `src/contracts/` | Tipos y validadores de escenario, guardado, exportación y mensajes | Ningún módulo de juego |
| Datos del escenario | `src/scenarios/` | Isla del muro, facciones iniciales, mapa y reglas de campaña | Contratos |
| Simulación | `src/simulation/` | Estado, generador aleatorio con semilla, comandos, economía, población, fronteras, contacto y evaluación de objetivos. Pruebas en Node junto al código. | Contratos |
| Worker | `src/worker/` | Bucle temporal, cola de comandos y publicación de instantáneas | Contratos, simulación |
| Vista del mundo | `src/world-view/` | Terreno, cámara, capas estratégicas, edificios, sprites y selección | Contratos, Three.js |
| Persistencia | `src/persistence/` | Guardar y recuperar en el navegador, migrar guardados de versiones anteriores, importar escenarios, descargar JSON | Contratos |
| Interfaz | `src/app/` | Menús, modos, controles de tiempo, objetivo, historial y manejo de errores | Worker, vista, persistencia, datos |
| Publicación | `.github/workflows/` | Compilación y despliegue estático | Compilación de la app |

## Límites entre módulos

La simulación recibe datos y comandos. Puede ejecutarse sin React ni Three.js. El contacto al caer el muro se procesa en la simulación, y la vista retira el muro a partir del nuevo estado. La interfaz traduce la selección a comandos. El contrato de exportación permite sumar otro canal de lectura sin cambiar las reglas ni el renderizado.
