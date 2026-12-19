# Backlog inicial

WS-01, WS-02, WS-03, WS-18 y WS-04 están hechas: el hito 1 quedó cerrado el 2026-12-11. Matías aprobó el cuadro de la aldea, y el contrato de mapa sigue sin alturas porque la escena local las deriva de la semilla (D3). Los dibujos de Gippy con la paleta ([Recursos](RECURSOS.md)) se suman cuando estén. La demo está publicada en [LiveDemos](https://matseddens.github.io/LiveDemos/world-sandbox/). WS-05 está hecha: contratos de escenario, estado y mensajes, paso mensual con semilla y reloj en un Worker, con pausa, velocidades y avance de un mes o un año. WS-06 está hecha: un motor de historias que toma rasgos, recuerdos, familias y eventos de archivos JSON, probado con dos escenarios, la isla y la estación ([diseño](superpowers/specs/2026-12-11-ws06-mecanicas-eventos-design.md)). Los textos, las familias y los números de la isla son provisorios y se corrigen en esos archivos. De WS-14 ya están las corridas en lote, el resumen por año y un informe para leer (`npm run simular`); faltan las señales y partir de un corte. La gramática gráfica se rehízo el 2026-12-13 con dos cuadros fijos, la isla entera y la aldea, que Matías aprobó ese mismo día. El resto está pendiente. Los IDs de requisito (S) y de decisión (D) apuntan a [Specs](SPECS.md).

| ID | Hito | Trabajo | Depende de | Entrega comprobable |
| --- | --- | --- | --- | --- |
| WS-01 | 1 | Crear base TypeScript, React, Vite y Three.js | — | La aplicación abre y prepara una compilación estática. |
| WS-02 | 1 | Definir el contrato mínimo de mapa (regiones, adyacencias, coordenadas compartidas, muro) con su validador, y modelar la isla con él | WS-01 | Se reconoce la división de la isla en el mapa. El validador rechaza un mapa con una referencia rota. |
| WS-03 | 1 | Implementar cámara y aldea de muestra en estilo PS1, y la misma aldea en variante voxel con destrucción | WS-02 | Zoom reversible del mapa a edificios 3D y personajes 2D. Las dos variantes se pueden comparar y queda elegido el estilo, con el peso de cada una medido. S01, D3 |
| WS-18 | 1 | Llevar la aldea a un cuadro de referencia visual: sprites y texturas dibujados en Piskel por Matías y Gippy, terreno con alturas, cámara casi isométrica, paleta y luz definidas | WS-03 | Matías aprueba una imagen fija de la aldea con la calidad buscada. Queda decidido si el contrato de mapa necesita alturas. D3 |
| WS-04 | 1 | Publicar la demo en la carpeta `world-sandbox/` del repositorio LiveDemos | WS-18 | La demo abre en Pages con sus recursos. S08 |
| WS-05 | 2 | Ampliar los contratos, sumar el generador con semilla y el paso mensual en Worker | WS-02 | Pausa, velocidad, avance de un mes y de un año producen estados coherentes. La misma semilla y los mismos comandos dan el mismo estado. Pruebas de comandos en Node. S02 |
| WS-06 | 2 | Agregar economía, construcción, eventos con opciones, rasgos, líderes y políticas de facción | WS-05 | Las dos comunidades crecen y las prioridades cambian su evolución. Respuestas distintas producen rasgos distintos. Una facción sin jugador decide sola. S02, S09, D1 |
| WS-13 | 2 | Implementar el director | WS-06 | Con la misma semilla el director elige la misma secuencia de eventos. Después de una crisis mayor respeta el período de respiro. S10, D5 |
| WS-07 | 2 | Implementar apertura, contacto según rasgos y acceso entre mitades | WS-13 | El evento sucede una vez y cambia cruce, relación y escena. Rasgos distintos dan contactos distintos. S03 |
| WS-08 | 2 | Guardar y reanudar la partida | WS-07 | La recarga conserva estado e historial sin repetir eventos, y la aldea se ve igual. La prueba de referencia hasta el año 50 pasa. Un guardado de otra versión se migra o se rechaza sin perder la partida. S06 |
| WS-09 | 3 | Implementar la disputa como entidad mensual, el daño de edificios y el objetivo de campaña | WS-07 | Una disputa dura varios meses, se ve en la escena local y deja daño visible. Se completa una campaña y se muestra el resultado. S04, D2 |
| WS-10 | 3 | Importar escenarios y abrirlos en sandbox | WS-08, WS-09 | Una variante cambia año y contacto. Un JSON inválido conserva la sesión. S05 |
| WS-14 | 4 | Correr corridas en lote en Node | WS-08 | 100 corridas hasta el año 50 terminan sin interfaz, cada una con semilla, resumen y señales. Repetir una semilla reproduce la corrida. S11 |
| WS-15 | 4 | Comparar y ordenar corridas en la interfaz | WS-14 | Se ven las corridas ordenadas por señales, con su resumen, y se elige una. S11 |
| WS-16 | 4 | Armar el canon por tramos | WS-15 | Se corta una corrida en un punto, se corren continuaciones y se elige una. El canon se guarda, se carga y se reproduce exacto. S12, D4 |
| WS-17 | 4 | Poner en escena un momento canon | WS-16, WS-03 | Se elige un momento del canon y la escena local lo muestra con facciones, edificios, daño y participantes, sin avanzar la simulación. S13 |
| WS-11 | 5 | Exportar estado, historial completo, resumen por año y canon para el narrador IA | WS-10, WS-16 | El JSON permite reconstruir lo ocurrido del año 0 al 50 en una conversación. S07, D5 |
| WS-12 | 5 | Comprobar la primera versión publicada | WS-04, WS-11, WS-17 | Campaña, reanudación, variante, canon en escena y exportación funcionan desde Pages. S08 |

Los IDs WS-13 a WS-18 se sumaron después de las decisiones del 2026-12-10. La tabla sigue el orden de trabajo, no el orden numérico.

## Después de la primera versión

- Editor visual de mapas, reglas y eventos.
- Batalla táctica en la escena local, como reemplazo de la función de resolución de disputas.
- Personalidades del director.
- Escenarios de otras escalas y géneros.
- Conexión en vivo con el narrador IA y propuestas de giros como órdenes con aceptación humana.
- Partida compartida, simulación persistente y versión descargable, según el uso de la versión web.
