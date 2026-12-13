# Especificación de producto v0.2

## Alcance

Juego de navegador para un jugador y motor sandbox de storytelling. Campaña, storytelling y sandbox comparten simulación, mapa y reglas. La isla del muro es el escenario de referencia. La primera versión apunta a demostrar el ciclo completo de una partida, el armado de un canon y el intercambio del estado con el narrador IA.

| ID | Requisito | Criterio de aceptación |
| --- | --- | --- |
| S01 | Cámara y representación | Desde el mapa cenital se puede enfocar una aldea y acercarse con continuidad espacial. Se distinguen terreno y edificios 3D, habitantes en sprites 2D y el muro a ambas escalas, con la estética elegida en D3. Se puede volver al mapa. |
| S02 | Tiempo y crecimiento | La partida comienza en año 0 con dos desembarcos. Se puede pausar, avanzar un mes, avanzar un año o cambiar la velocidad. Cada facción actualiza población, alimentos y edificios en cada mes simulado. Las decisiones de una facción las toma el jugador o la política de la facción, con los mismos comandos. |
| S03 | Muro y contacto | El muro impide el cruce antes del evento. Al completar el año 50 se abre el paso. El tipo de contacto depende de los rasgos de las comunidades y, en campaña, abre un conflicto. El sandbox puede elegir otro año y aplicar paz, tregua o guerra. El evento aparece una sola vez en el historial. |
| S04 | Campaña | El jugador elige facción, toma decisiones de desarrollo, responde eventos y, después de la apertura, puede disputar un objetivo territorial. Una disputa dura varios meses y se ve en la escena local. La interfaz indica objetivo, progreso y resultado. |
| S05 | Sandbox | Se puede importar un escenario JSON con mapa, facciones, reglas, eventos y objetivos opcionales, iniciarlo y observarlo, intervenir o simularlo en lote. Un archivo incompatible muestra un error y conserva la partida abierta. |
| S06 | Persistencia | Al recargar se puede continuar con el mismo año, facciones, eventos aplicados y recursos. La aldea enfocada muestra los mismos edificios en las mismas posiciones, con el mismo daño, que antes de recargar. Un guardado de una versión anterior del formato se migra o se rechaza con un error claro, sin perder la partida abierta. |
| S07 | Narrador IA | Se descarga un JSON versionado con el estado visible, el historial completo de eventos, un resumen por año y, si existe, el canon, sin OCR. El archivo permite explicar qué pasó con el muro y ambas comunidades desde el año 0. |
| S08 | Publicación | La versión se puede abrir en GitHub Pages, en la carpeta `world-sandbox/` del repositorio LiveDemos, y carga el mapa, sus recursos y el Worker desde esa ruta. |
| S09 | Eventos y rasgos | Cada tanto ocurre un evento con opciones de respuesta. La respuesta suma rasgos a la comunidad y los rasgos influyen en su evolución y en el contacto al caer el muro. Cada comunidad tiene un líder con nombre. Dos corridas con respuestas distintas terminan con comunidades de rasgos distintos. |
| S10 | Director | El director elige qué eventos ocurren y cuándo, según la tensión acumulada. Con la misma semilla produce la misma secuencia. Después de una guerra o crisis mayor hay un período sin otra crisis mayor; los umbrales se fijan al implementar. |
| S11 | Corridas en lote | Se corren 100 corridas de un escenario hasta el año 50 sin interfaz. Cada corrida queda con su semilla, su resumen y señales para ordenarla (guerras parejas, cambios de líder, eventos raros). Repetir una semilla reproduce la misma corrida. |
| S12 | Canon por tramos | Se elige una corrida, se fija un punto de corte y se corren continuaciones desde ese punto. El canon es una cadena de tramos (punto de corte, semilla) que se reproduce exacta, se guarda y se carga. La elección la hace el autor; el ordenamiento solo ayuda. |
| S13 | Escena de un momento canon | Se elige un momento del canon y la escena local muestra las facciones, edificios, daño y participantes de ese momento. Poner en escena no avanza ni modifica la simulación. |

## Primer ciclo jugable

Un paso equivale a un mes y "avanzar un año" son doce pasos. Antes de la apertura, la facción prioriza alimento o construcción y responde los eventos que el director le presenta. Después, puede ordenar la disputa de regiones adyacentes. Para la primera campaña, el objetivo propuesto es controlar la aldea rival. La facción rival decide con su política, según sus rasgos. Las fórmulas de crecimiento, el resultado de disputas y los valores iniciales se ajustarán al implementar el segundo hito. Desde WS-05, las reglas del paso mensual viven en el escenario (`rules` en `scenario.json`): producción según la cosecha de cada mes, consumo, nacimientos y muertes, y construcción de casas cuando falta vivienda y hay reserva.

La importación JSON es la primera herramienta de edición. El editor gráfico, la batalla táctica en la escena local, la conexión en vivo con el narrador, el multijugador y la versión descargable quedan para una etapa posterior.

## Decisiones tomadas

Tomadas el 2026-12-10.

| ID | Pregunta | Decisión | Por qué |
| --- | --- | --- | --- |
| D1 | ¿Qué vale la pena observar y decidir durante los 50 años antes de la caída del muro? | Eventos con elecciones que suman rasgos a cada comunidad, más un líder con nombre por comunidad. Decide el jugador o la política de la facción. | Une el antes y el después del muro, alimenta el historial que lee el narrador y funciona igual en campaña que en corridas en lote. |
| D2 | ¿La disputa territorial se resuelve por año o en pasos más finos? | Paso mensual único. La disputa es una entidad con duración y su resultado mensual sale de una función de resolución separada. | Coherente con pausa y velocidad, determinista y abarcable. La función separada deja lugar para reemplazarla por una batalla táctica en la escena local. |
| D3 | ¿Cuál es la dirección de arte y de dónde salen los modelos 3D y los sprites? | Escenarios 3D de baja resolución con sprites, al estilo PS1, con Final Fantasy Tactics como referencia de estilo. Se comparó con una variante voxel con destrucción en WS-03 y quedó elegido PS1 (2026-12-10); la variante voxel se retiró del código. Los recursos se dibujan en Piskel según [Recursos](RECURSOS.md). La escena se dibuja a la resolución de la pantalla, siempre en píxeles enteros, con los sprites a escala 1:1 en la vista de la aldea; el aspecto pixelado lo dan los dibujos y las texturas, no la pantalla (2026-12-13, pendiente de la aprobación de Matías; antes eran 480 líneas estiradas, que se veían borrosas y hacían titilar a los personajes). La isla es una sola superficie con relieve, la misma en el mapa y en la aldea; los escalones son terrazas de borde orgánico, no casillas (aprobado por Matías el 2026-12-13). La montaña, los ríos y las aldeas los define el escenario, sin cambiar el contrato del mapa. | Es la estética buscada y ya tiene un flujo probado de escenarios 3D con sprites dibujados a mano. Con las dos variantes a la vista, PS1 es la elegida; el rendimiento de ambas resultó parejo. |
| D4 | ¿Cómo se arma el canon de un escenario? | Por tramos: se elige una corrida, se corta en un punto y se eligen continuaciones desde ahí. | Cada tramo sale de un estado real, así el roleo nace de la simulación y no de forzar eventos. El canon se reproduce exacto. |
| D5 | ¿Quién narra? | Dos capas: un director determinista dentro de la simulación y un narrador IA fuera, que lee exportaciones. Los giros del narrador entran como órdenes aceptadas. | La misma semilla sigue dando la misma historia y la partida funciona sin conexión. |
