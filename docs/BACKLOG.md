# Backlog inicial

Todas las tareas están pendientes. Los IDs de requisito apuntan a [Specs](SPECS.md). Empezar por **WS-01**.

| ID | Hito | Trabajo | Depende de | Entrega comprobable |
| --- | --- | --- | --- | --- |
| WS-01 | 1 | Crear base TypeScript, React, Vite y Three.js | — | La aplicación abre y prepara una compilación estática. |
| WS-02 | 1 | Modelar la isla, sus costas y el muro con datos de escenario | WS-01 | Se reconoce la división de la isla en el mapa. |
| WS-03 | 1 | Implementar cámara y aldea de muestra | WS-02 | Zoom reversible del mapa a edificios 3D y personajes 2D. S01 |
| WS-04 | 1 | Preparar GitHub Pages y publicar la demo | WS-03 | La demo abre en Pages con sus recursos. S08 |
| WS-05 | 2 | Definir contratos y avance anual en Worker | WS-02 | Pausa, velocidad y paso manual producen estados coherentes. S02 |
| WS-06 | 2 | Agregar economía, construcción y decisiones de facción | WS-05 | Las dos comunidades crecen y las prioridades cambian su evolución. S02 |
| WS-07 | 2 | Implementar apertura, contacto y acceso entre mitades | WS-06 | El evento sucede una vez y cambia cruce, relación y escena. S03 |
| WS-08 | 2 | Guardar y reanudar la partida | WS-07 | La recarga conserva estado e historial sin repetir eventos. S06 |
| WS-09 | 3 | Implementar disputa territorial y objetivo de campaña | WS-07 | Se completa una campaña y se muestra el resultado. S04 |
| WS-10 | 3 | Importar escenarios y abrirlos en sandbox | WS-08, WS-09 | Una variante cambia año y contacto. Un JSON inválido conserva la sesión. S05 |
| WS-11 | 4 | Exportar estado y eventos para Gippy | WS-10 | El JSON permite reconstruir el año 50 en una conversación. S07 |
| WS-12 | 4 | Comprobar la primera versión publicada | WS-04, WS-11 | Campaña, reanudación, variante y exportación funcionan desde Pages. S08 |

## Después de la primera versión

- Editor visual de mapas, reglas y eventos.
- Escenarios de otras escalas y géneros.
- Conexión en vivo para observadores y propuestas de órdenes con aceptación humana.
- Partida compartida, simulación persistente y versión descargable, según el uso de la versión web.
