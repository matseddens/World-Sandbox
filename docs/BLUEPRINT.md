# Blueprint técnico v0.2

TypeScript, React, Vite, Three.js y un Web Worker. GitHub Pages sirve la compilación estática. La partida vive en el navegador. El mismo código de simulación corre en Node para las corridas en lote.

```mermaid
flowchart TD
    JSON["Escenario JSON"] --> V["Validación de formatos"]
    V --> W["Simulación en Worker"]
    V --> L["Corridas en lote (Node)"]
    L --> C["Comparador y canon"]
    C --> UI
    UI["Interfaz React"] -->|Órdenes y tiempo| W
    W -->|Estado y eventos| UI
    UI --> R["Mapa y escena Three.js"]
    UI --> P["Guardado local"]
    P --> V
    UI --> E["Exportación para el narrador IA"]
```

## Reglas de implementación

- El Worker es dueño del estado de partida. La interfaz envía comandos y recibe instantáneas. Three.js dibuja a partir de una instantánea y del nivel de zoom.
- La simulación usa pasos discretos de un mes. En cada paso aplica órdenes válidas, calcula producción y crecimiento, avanza disputas, deja que el director decida eventos, aplica eventos de calendario y evalúa objetivos. El paso devuelve el estado y los eventos generados. "Avanzar un año" son doce pasos.
- El motor no conoce ningún escenario. Rasgos, recuerdos, grupos, eventos, nombres y textos se declaran en JSON. Un rasgo mueve la simulación cuando el escenario lo conecta a una palanca; sumar una palanca requiere programar, sumar un rasgo o un evento no. Una prueba revisa que el motor no importe escenarios ni use sus palabras.
- Toda decisión es un comando. Cuando una facción no la controla el jugador, su política genera los comandos en cada punto de decisión, según los rasgos de la facción. Campaña y corridas en lote usan el mismo camino.
- El director vive dentro de la simulación. Lee la tensión acumulada del estado y decide qué eventos ocurren y cuándo, usando el generador con semilla. Ningún modelo de lenguaje participa del paso de simulación.
- Una disputa es una entidad con ID, región, participantes, mes de inicio y resultado. Su avance mensual sale de una función de resolución separada, para poder reemplazarla más adelante por una batalla táctica en la escena local.
- Cada edificio tiene un estado de daño en la simulación. La vista muestra la destrucción a partir de ese estado y nunca la inventa.
- Cada evento de escenario tiene ID estable. El guardado conserva los IDs ejecutados para que restaurar una partida no vuelva a dispararlos.
- La simulación es determinista. El azar no sale de una tira única: cada tirada nace de la semilla, el mes, la comunidad y el asunto (`streams.ts`). Así, cambiar una decisión no cambia el clima ni los demás sorteos, y dos mundos con una sola respuesta distinta se pueden comparar. El mismo escenario, la misma semilla y los mismos comandos producen el mismo estado. La ubicación de edificios y habitantes en la escena local se deriva de la semilla y del ID de región, así la aldea se ve igual después de recargar.
- Las corridas en lote son el mismo código de simulación ejecutado en Node, sin React ni Three.js. Un tramo de canon arranca desde el estado en su punto de corte con una semilla nueva.
- La escena de un momento canon reproduce un estado guardado. No avanza ni modifica la simulación.
- Usar IDs de región y una unidad de coordenadas compartida para terreno, edificios, entidades y selección. La cámara interpola altura e inclinación alrededor del punto enfocado.
- Mantener contratos versionados y validar archivos al importarlos. Cada cambio de `schemaVersion` viene con una migración desde la versión anterior o con un rechazo explícito. Los mensajes del Worker devuelven resultado o error asociado al comando. Pausar al restaurar para que el mundo no avance durante la carga.
- La simulación se prueba sin interfaz, en Node, sin React ni Three.js. Cada comando tiene pruebas para el caso válido y el inválido. Una prueba de referencia corre la isla del muro con una semilla fija hasta el año 50 y compara el resultado con un estado guardado. Las pruebas se escriben antes que la lógica que comprueban.
- Usar rutas de recursos compatibles con la base de GitHub Pages y comprobar la aplicación publicada con sus recursos y su Worker.

## Contratos propuestos

| Contrato | Campos y reglas |
| --- | --- |
| Escenario | Versión 2: `schemaVersion`, `id`, duración, mapa y regiones con adyacencias, vocabulario y textos, rasgos, recuerdos, conexiones con las palancas, reglas de grupos, líder, relevo y política, secretos, facciones con sus grupos, reglas de economía, y eventos con condiciones, opciones y efectos. Más adelante, parámetros del director y objetivos opcionales. IDs únicos y referencias válidas: un error nombra archivo, campo y motivo. |
| Estado | Mes entero desde el inicio, semilla, regiones y propietarios, facciones con grupos (rasgos, recuerdos, vínculos, secreto) y líder, prioridad, comunidad del jugador, evento pendiente, eventos programados, registro de decisiones, recursos, población, edificios con daño, disputas, tensión del director, órdenes, relaciones, disponibilidad de cruces, historial completo de eventos y resumen por año. |
| Guardado | `schemaVersion`, escenario completo, estado (con su semilla), IDs de eventos aplicados, canon si existe y resultado de campaña si existe. Contiene lo necesario para continuar sin depender de otro archivo. |
| Corrida | Hoy: ID del escenario, semilla, años, resumen por año, historial y decisiones. Más adelante: `schemaVersion`, tramo de partida y señales de ordenamiento. |
| Canon | `schemaVersion`, ID del escenario y lista ordenada de tramos. Cada tramo indica semilla y mes de corte. Reproducir la lista desde el escenario da el mismo estado final. |
| Exportación | `schemaVersion`, ID del escenario, mes y año, facciones con rasgos y líderes, territorios, recursos, relaciones, disputas, órdenes, historial completo de eventos, resumen por año y canon si existe. Lugares o personajes cuando existan. |
| Comandos | Iniciar (jugando una comunidad o ninguna), pausar, reanudar, cambiar velocidad, avanzar un mes, avanzar un año, responder evento y fijar prioridad. Faltan restaurar y emitir orden. Con un evento sin responder el tiempo no avanza. La semilla y el registro de decisiones alcanzan para repetir una partida. Una orden inválida debe devolver el motivo sin modificar el estado. |

Las dos primeras entregas pueden usar un único mapa regional. El escenario concentra los datos particulares de la isla para que la simulación pueda reutilizarse en otros mapas.
