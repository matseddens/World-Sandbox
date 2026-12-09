# Especificación de producto v0.1

## Alcance

Juego de navegador para un jugador. Campaña y sandbox comparten simulación, mapa y reglas. La isla del muro es el escenario de referencia. La primera versión apunta a demostrar el ciclo completo de una partida y el intercambio del estado con Gippy.

| ID | Requisito | Criterio de aceptación |
| --- | --- | --- |
| S01 | Cámara y representación | Desde el mapa cenital se puede enfocar una aldea y acercarse con continuidad espacial. Se distinguen terreno y edificios 3D, habitantes en sprites 2D y el muro a ambas escalas. Se puede volver al mapa. |
| S02 | Tiempo y crecimiento | La partida comienza en año 0 con dos desembarcos. Se puede pausar, avanzar un año o cambiar la velocidad. Cada facción actualiza población, alimentos y edificios en cada año simulado. |
| S03 | Muro y contacto | El muro impide el cruce antes del evento. Al completar el año 50 se abre el paso y comienza la guerra en campaña. El sandbox puede elegir otro año y aplicar paz, tregua o guerra. El evento aparece una sola vez en el historial. |
| S04 | Campaña | El jugador elige facción, toma decisiones de desarrollo y, después de la apertura, puede disputar un objetivo territorial. La interfaz indica objetivo, progreso y resultado. |
| S05 | Sandbox | Se puede importar un escenario JSON con mapa, facciones, reglas, eventos y objetivos opcionales, iniciarlo y observarlo o intervenir. Un archivo incompatible muestra un error y conserva la partida abierta. |
| S06 | Persistencia | Al recargar se puede continuar con el mismo año, facciones, eventos aplicados y recursos. |
| S07 | Gippy | Se descarga un JSON versionado con el estado visible y el historial reciente, sin OCR. El archivo permite explicar qué pasó con el muro y ambas comunidades. |
| S08 | Publicación | La versión se puede abrir en GitHub Pages y cargar el mapa, sus recursos y el Worker desde la ruta del repositorio. |

## Propuesta para el primer ciclo jugable

Un turno equivale a un año. Antes de la apertura, el jugador prioriza alimento o construcción. Después, puede ordenar la disputa de regiones adyacentes. Para la primera campaña, el objetivo propuesto es controlar la aldea rival. El rival puede usar las mismas acciones mediante reglas simples. Las fórmulas de crecimiento, el resultado de disputas y los valores iniciales se ajustarán al implementar el segundo hito.

La importación JSON es la primera herramienta de edición. El editor gráfico, la conexión en vivo con Gippy, el multijugador y la versión descargable quedan para una etapa posterior.
