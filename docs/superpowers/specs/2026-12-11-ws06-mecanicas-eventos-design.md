# WS-06: motor de historias y su primer escenario

Diseño reescrito el 2026-12-13, **pendiente de la aprobación de Matías**. Reemplaza al borrador del 2026-12-11, que mezclaba el motor con la historia de la isla.

Cómo leerlo: lo marcado **(Matías)** ya lo decidió él. Todo lo demás es propuesta de Claude y se puede corregir. La Parte 2 es la que más necesita su mirada, porque ahí está el significado.

## Qué estamos construyendo

Un **motor** que hace vivir comunidades durante décadas y deja un registro de lo que les pasó. No sabe nada de tribus, dioses ni muros. Lee un **escenario**, que es un conjunto de archivos de datos, y con eso produce historias.

**La isla del muro** es el primer escenario. Sirve para contar esa historia y para probar que el motor alcanza.

| | Motor | Escenario |
| --- | --- | --- |
| Pregunta | ¿Cómo cambia una comunidad con lo que le pasa y lo que decide? | ¿Quiénes son, qué traen y qué les puede pasar? |
| Contiene | Reglas de grupos, rasgos, recuerdos, vínculos, economía, líderes, relevo, eventos, decisiones y corridas | Nombres, valores iniciales, qué rasgos existen y qué mueven, eventos, textos |
| Vive en | `src/simulation/`, `src/batch/`, `src/contracts/` | `src/scenarios/<escenario>/` |
| Lo cambia | Quien programa | Quien escribe, sin programar |

**La prueba de que es un motor:** un segundo escenario mínimo, con otros rasgos, otros eventos y otra cantidad de comunidades, corre sin tocar una línea del motor.

### El método (Matías)

1. Simular muchas veces los 50 años.
2. Mirar qué variedad de historias aparece, con qué frecuencia pasa cada cosa y qué eventos únicos dejó alguna corrida.
3. Con eso, armar juntos la línea de tiempo canónica. La elección puede ser metadiscursiva: "en tantos de cien mundos pasó esto; este es el que contamos".

Ningún final está fijado y no existe una lista cerrada de finales: hay que dejar espacio a la sorpresa.

### Caminos considerados

1. **Solo mecánicas que se combinan.** Da la mayor sorpresa, pero faltan los golpes que nadie espera.
2. **Historias escritas con ramas.** Es lo más controlado, pero solo pasa lo que alguien escribió.
3. **Mecánicas como base, más un mazo de eventos raros escritos a mano. Elegido (Matías).** El evento raro está escrito, pero lo que provoca depende de cómo está la comunidad en ese momento.

### Fallaría aunque funcione

- Que un evento lleve a un desenlace fijo.
- Que el resultado dependa solo del azar y no de las decisiones.
- Que las cien corridas se parezcan.
- Que haya que programar para sumar un evento, un rasgo o un secreto.
- Que el motor nombre algo de la isla.

### Queda para otras tareas

- La caída del muro y el contacto entre comunidades (WS-07). Las corridas muestran **cómo llega** cada comunidad al año 50, no qué pasa después.
- El director con ritmo dramático (WS-13). Por ahora los eventos salen por sorteo.
- Comparar corridas dentro del juego y armar el canon (WS-15, WS-16).
- El narrador IA (WS-11). Ninguna IA participa de la simulación.
- Que la aldea en 3D muestre familias o eventos.
- Cargar escenarios desde la interfaz (WS-10). El lote sí recibe cuál correr.
- Otras economías. El motor trae una: un recurso que se consume y viviendas que se construyen. El escenario les pone nombre y números.

---

# Parte 1. El motor

Los ejemplos de esta parte son inventados a propósito, para no confundir una pieza del motor con algo de la isla.

## 1. Las piezas

**Comunidad.** Tiene grupos, un líder, un depósito común, viviendas y una prioridad. Un escenario puede tener una, dos o más.

**Grupo.** Es la unidad de la historia. El escenario decide cómo se llama: familia, clan, cuadrilla. Tiene:

- nombre y cantidad de miembros, sin personas individuales;
- un valor de 0 a 100 por cada **rasgo** que declara el escenario;
- sus **recuerdos**;
- sus **vínculos**: un valor de −100 a 100 hacia cada otro grupo de su comunidad y hacia cada otra comunidad;
- una reserva propia, escondida del depósito común;
- un **secreto**, opcional.

**Rasgo.** El motor no trae ninguno. El escenario los declara con nombre, descripción y los dos extremos de la barra.

**Recuerdo.** Algo del pasado que cada grupo cuenta a su manera: un reparto de 100 puntos entre interpretaciones que declara el escenario. Ejemplo: "¿por qué se hundió el puente?", con *descuido*, *sabotaje* y *mala suerte*.

**Secreto.** Un dato escondido con un nombre. No hace nada por sí solo: un evento puede pedirlo como condición, revelarlo o plantarlo.

**Marca.** Una etiqueta que un evento deja en un grupo o en una comunidad, para que otro evento la lea más adelante. Así se encadenan las historias sin escribir ramas.

Los rasgos y recuerdos de la comunidad son el promedio de sus grupos, pesado por miembros. No se guardan aparte: se calculan.

## 2. Qué mueven los rasgos

Los rasgos actúan de dos maneras: inclinan las **decisiones** (sección 6) y mueven la **vida de todos los meses**. Para lo segundo, el motor ofrece una lista cerrada de **palancas** y el escenario conecta cada rasgo con las que quiera.

| Palanca | Qué cambia |
| --- | --- |
| `desvio` | Parte de lo que produce el grupo que va a su reserva escondida |
| `trabajo` | Cuánto rinde el trabajo del grupo |
| `gasto-ritual` | Consumo extra del depósito, aparte de comer |
| `nacimientos` | Tasa de nacimientos del grupo |
| `division` | Con cuántos miembros se parte en dos |
| `apoyo-lider` | Cuánto respalda al líder |

Una conexión se escribe así: `{ "rasgo": "avaricia", "palanca": "desvio", "en0": 0, "en100": 0.3 }`. Entre los extremos el valor crece en línea recta. Si varios rasgos tocan una palanca, se suman. Cada palanca tiene un mínimo y un máximo fijados en el motor, para que ningún escenario la rompa.

Sumar una palanca nueva sí requiere programar. Sumar un rasgo, no.

## 3. El mes, paso a paso

Los pasos 1 a 6 se hacen para cada comunidad, en el orden del escenario. Los eventos van al final, cuando todas terminaron su mes:

1. **Prioridad.** Quien decide, jugador o política, la mantiene o la cambia entre *alimento* y *construcción*. La política la revisa una vez por año y cuando hay hambre.
2. **Producción y consumo.** Cada grupo trabaja y aporta, con sus desvíos. Todos comen del depósito; cuando se vacía, cada grupo usa su reserva. Con la prioridad en construcción va más gente a construir.
3. **Nacimientos, muertes y hambre**, por grupo.
4. **Grupos.** Los grandes se dividen y los que se quedan sin miembros se extinguen. Al dividirse, el grupo nuevo hereda rasgos, recuerdos y vínculos. El secreto queda en el grupo original.
5. **Líder.** Puede morir, por edad, o ser depuesto, cuando el apoyo promedio baja de un umbral durante varios meses.
6. **Relevo generacional**, si toca.
7. **Eventos.** Primero los que estaban programados para este mes. Si no había ninguno, se sortea uno.

El paso sigue siendo una función pura: recibe el escenario, el estado y las decisiones, y devuelve el estado nuevo y lo que pasó.

### El mismo mundo con otra decisión

Hoy todo el azar sale de una sola tira de números. Con eso, cambiar una respuesta en el año 3 también cambiaría el clima del año 20, y no se sabría si la historia cambió por la decisión o por la suerte.

Propuesta: cada cosa saca su azar de la semilla, el mes, la comunidad y el asunto (cosecha, nacimientos, sorteo de eventos, política). Así, **con la misma semilla llueve siempre en los mismos meses**, se decida lo que se decida. Permite comparar dos mundos que difieren solo en una decisión, que es justo lo que pide el método.

## 4. Líder y relevo

**Líder.** Tiene nombre, edad y grupo. Sus rasgos son los de su grupo. El escenario declara con qué rasgos se elige; asume el candidato del grupo con mejor puntaje, sumando el vínculo que le tienen los demás. Los nombres salen de una lista del escenario.

**Relevo.** Cada cierta cantidad de años, que fija el escenario, cambia la generación. Los rasgos de cada grupo se acercan un poco a los de su comunidad y reciben algo de azar. Cada rasgo, recuerdo y vínculo declara cuánto se **gasta** en un relevo. Lo que un evento reavivó hace poco no se gasta.

Un recuerdo gastado no desaparece: sus interpretaciones se emparejan. La historia se sigue contando, pero ya sin certeza.

## 5. Eventos

Un evento es un dato. Ejemplo completo:

```json
{
  "id": "deposito-descubierto",
  "toca": "grupo",
  "cuando": { "todas": [
    { "dato": "grupo.reserva", "mayor": 20 },
    { "dato": "comunidad.meses-de-comida", "menor": 2 }
  ] },
  "peso": 4,
  "pausa": 36,
  "texto": "Encontraron comida escondida en lo de {grupo}. {lider} tiene que decidir.",
  "opciones": [
    {
      "id": "perdonar",
      "texto": "Que devuelvan la mitad y no se hable más.",
      "afines": { "avaricia": 0.4, "firmeza": -0.6 },
      "efectos": [
        { "pasar-reserva": 0.5 },
        { "vinculo": "lider", "cambia": 15 },
        { "programar": "deuda-de-honor", "en-meses": [12, 60] }
      ]
    },
    {
      "id": "echarlos",
      "texto": "Que se vayan.",
      "afines": { "firmeza": 0.8 },
      "efectos": [
        { "irse": "grupo" },
        { "rasgo": "firmeza", "de": "comunidad", "cambia": 5 }
      ]
    }
  ]
}
```

- **toca**: a quién le pasa. Puede ser la comunidad, un grupo o un par de grupos. El motor elige al azar entre los que cumplen la condición.
- **cuando**: comparaciones sobre datos del estado, combinadas con `todas`, `alguna` y `ninguna`. Se puede preguntar por mes y año, comida, población, viviendas, hambre reciente, rasgos, recuerdos, vínculos, secretos, marcas, edad del líder y por si un evento ya ocurrió.
- **peso**: qué tan probable es frente a los otros posibles. Puede subir o bajar según un rasgo.
- **pausa**: meses hasta que pueda repetirse en esa comunidad.
- **opciones**: una o más. Con una sola, el evento pasa sin que nadie decida.

**Efectos disponibles.** Cambiar un rasgo, un recuerdo, un vínculo, la comida, las viviendas o los miembros; pasar la reserva al depósito; poner o sacar una marca; plantar o revelar un secreto; hacer que un grupo se vaya; deponer al líder; programar otro evento. Igual que con las palancas, la lista es cerrada y los escenarios la combinan.

Programar no garantiza: cuando llega el mes, el evento vuelve a mirar su condición. Si no se cumple, no pasa, y queda anotado en el registro de la corrida.

### Eventos raros

Son eventos comunes con la marca `raro`. Van en un mazo aparte, con una probabilidad mensual propia y muy baja, para que sumar eventos comunes no los tape. Cada uno puede limitarse a una vez por corrida. Usan los mismos efectos que los demás: ninguno puede declarar un final.

## 6. Quién decide

Toda decisión es un comando, venga del jugador o de la política: `responder-evento` y `fijar-prioridad`.

**La política.** Cada opción declara qué rasgos la favorecen (`afines`). El puntaje combina los rasgos del líder y los de la comunidad, más un poco de azar. Gana la opción de mayor puntaje. Nadie escribe qué decide cada comunidad: sale de cómo es.

**El jugador.** Elige una comunidad al empezar, o ninguna. Cuando le toca un evento, el tiempo se detiene hasta que responde; avanzar un año también se corta ahí. Las demás comunidades ya resolvieron su mes, y el siguiente no empieza hasta tener la respuesta, que se aplica en ese mismo mes. Una respuesta inválida devuelve el motivo y no cambia nada.

**Registro.** El estado guarda cada decisión con su mes, su comunidad y quién la tomó. Con la semilla y ese registro se reproduce la partida entera.

## 7. Corridas en lote

Es una versión temprana de WS-14. Se adelanta porque sin ella no hay método.

```
npm run simular -- --escenario isla-del-muro --corridas 100 --hasta 50
```

También acepta una semilla puntual y un archivo de respuestas fijas para una comunidad. Así se repite un mundo cambiando una sola decisión.

**Cada corrida** deja un JSON con la semilla, las mediciones de cada año, la línea de tiempo y las decisiones. Van a la carpeta `corridas/`, que no se sube al repositorio.

**El informe** es una página que se abre en el navegador, pensada para leer, no para auditar:

1. **De un vistazo:** cuántas corridas, cuántas comunidades desaparecieron y cómo se reparte cada rasgo y recuerdo en el año final.
2. **Familias de historias:** las corridas agrupadas por parecido, cada grupo con una corrida de ejemplo. Los grupos no llevan nombre: los bautizamos al mirarlos.
3. **Las que no se parecen a ninguna.**
4. **Lo que pasó una sola vez,** y los eventos raros, con la semilla para volver a ese mundo.
5. **Qué decidieron:** cuántas veces se eligió cada opción.
6. **Cada corrida por dentro:** su línea de tiempo en texto, año por año.

El informe usa los nombres que declara el escenario, así que sirve para cualquiera.

## 8. En el navegador

El panel suma, por comunidad, el líder, las barras de rasgos y la prioridad, con un botón para cambiarla si es la del jugador. Cuando le toca un evento aparece una tarjeta con el texto y las opciones. La tarjeta no muestra los efectos numéricos: se decide por lo que dice la historia.

---

# Parte 2. El escenario: la isla del muro

Todo esto es contenido, en archivos de `src/scenarios/isla-del-muro/`. Nada se programa.

## La historia de partida (Matías)

Las dos tribus vivían en otra isla y no se llevaban bien. Un cataclismo las obligó a irse. Los sobrevivientes de cada una llegaron a esta isla, cada grupo a su costa, con un muro en el medio. Cada tribu culpa a la otra y las dos creen que el Dios de la montaña las castigó. La pregunta es si esta vez pueden llevarse bien.

## Cómo se traduce a las piezas del motor

**Grupos:** familias. Seis por tribu, de unas cinco personas. Las del año 0 se escriben a mano, no se sortean: así, lo que cambie hasta el año 50 sale de lo que pasó y no del reparto inicial.

**Rasgos:**

| Rasgo | De 0 a 100 | Qué mueve todos los meses |
| --- | --- | --- |
| Fe | Descreídos — devotos de la montaña | Ofrendas (`gasto-ritual`) |
| Rencor | En paz con el pasado — lo tienen presente | Nada: pesa en las decisiones |
| Apertura | Encerrados — curiosos | Nada: cambia qué eventos aparecen |
| Lealtad | Cada uno por su lado — todos juntos | `apoyo-lider`, `division` |
| Codicia | Comparten — guardan | `desvio` |
| Coraje | Prudentes — arriesgados | Nada: pesa en las decisiones |

**El recuerdo:** "¿Quién tuvo la culpa del cataclismo?", con tres interpretaciones: *la otra tribu*, *el Dios* y *nosotros*. La tercera empieza casi en cero. Si crece, es porque algo la hizo crecer.

**Relevo:** cada 25 años. El rencor y la certeza sobre la culpa se gastan en parte. En el año 50 se encuentran los nietos, que escucharon la historia pero no la vivieron.

**Líder:** al principio se elige por lealtad y coraje.

## Los eventos del comienzo

Alcanza con una docena comunes y cuatro raros para probar el método. Los textos son provisorios hasta que Matías los escriba o los corrija.

| Tema | Eventos |
| --- | --- |
| La tierra | Sequía; tormenta; plaga en la cosecha; un verano generoso |
| La convivencia | Comida escondida; un robo y su juicio; una boda entre familias; un secreto que sale a la luz |
| La memoria | Un anciano lo cuenta de otra manera; una señal en la montaña; restos de la otra isla en la playa; humo del otro lado del muro |
| Raros | Llegan visitantes por mar; unas familias quieren volver a la isla vieja; aparece una cueva con pinturas anteriores a todos; una enfermedad que nadie conoce |

## Dos preguntas de la historia

No frenan la construcción, porque son datos. Propongo una respuesta para cada una.

1. **¿Las dos tribus arrancan iguales?** Propongo la misma cantidad de gente, comida y casas, pero familias de carácter distinto. Si una llega más fuerte, la diferencia del año 50 ya estaría explicada desde el año 0.
2. **¿Algo cruza el muro antes del año 50?** Propongo que crucen señales, como humo, ruidos o cosas que trae la marea, y nunca personas. Así cada tribu se imagina a la otra durante dos generaciones, y lo que imagina depende de su memoria.

---

# Parte 3. El segundo escenario

Se llama **La estación** y existe para probar el motor. Es chico y nadie tiene que pulirlo.

- **Una** sola comunidad, sin muro ni rivales: 24 personas en una base aislada, en cuatro cuadrillas. Dura 20 años.
- Tres rasgos que la isla no tiene: *disciplina*, *nostalgia* y *confianza en la Tierra*.
- Un recuerdo: "¿Por qué dejaron de llegar las naves?", con *nos olvidaron*, *hubo un accidente* y *algo pasó allá*.
- Aire en lugar de alimento, y módulos en lugar de casas.
- Un mapa de una sola región con un punto de llegada. Solo se corre en lote: no tiene vista 3D.
- Cuatro eventos comunes y uno raro.

Si para que funcione hay que tocar el motor, el motor estaba mal separado y se corrige ahí.

---

# Parte 4. Para quien lo construya

## Qué cambia en el código

- **Escenario:** suma vocabulario, rasgos, recuerdos, conexiones con palancas, relevo, líder, grupos iniciales, secretos y eventos. Sube `SCENARIO_SCHEMA_VERSION`. Se puede partir en archivos hermanos que el índice del escenario une antes de validar.
- **Estado:** las comunidades pasan a tener grupos, líder, prioridad, marcas, evento pendiente, eventos programados y fecha de los ya ocurridos. Se suma el registro de decisiones y desaparece `rng`, porque el azar sale de la semilla y el mes. Sube `STATE_SCHEMA_VERSION`. No hay guardados que migrar.
- **Textos que hoy están en el motor** ("desembarca", "termina una casa", "pasa hambre") pasan al escenario. Es una mezcla que ya existe.
- **Comandos:** `iniciar` recibe qué comunidad juega la persona, o ninguna. Se suman `responder-evento` y `fijar-prioridad`.
- **Documentos:** al terminar se actualizan `BLUEPRINT.md` (azar por asunto), `MODULOS.md` y `BACKLOG.md` (parte de WS-14 adelantada).

## Restricciones

- Todo es determinista: misma semilla y mismas decisiones, misma corrida, en Node y en el navegador. Las reglas usan solo suma, resta, multiplicación, división y redondeo, porque otras funciones pueden variar entre máquinas.
- `src/simulation/`, `src/batch/` y `src/contracts/` no importan nada de `src/scenarios/`, salvo las pruebas y el punto de entrada del comando. Una prueba lo controla.
- Un escenario mal escrito se rechaza diciendo el archivo, el campo y el motivo. Eso incluye referencias rotas: un evento que programa otro que no existe, o un rasgo sin declarar.
- El estado es un dato plano y copiable.
- TypeScript sin enums ni propiedades de parámetro.

## Criterios de terminado

**El motor**

1. La estación y la isla corren con el mismo motor. La estación se suma **después** de terminar el motor, en un cambio que solo toca su carpeta, sus pruebas y la lista de escenarios.
2. 100 corridas de la isla hasta el año 50 terminan sin errores en menos de dos minutos en la laptop de Matías.
3. Repetir una semilla da una corrida idéntica.
4. Con la misma semilla y una sola respuesta distinta, el clima es el mismo y las comunidades terminan con rasgos distintos (S09).
5. Sumar un evento a un escenario no requiere tocar ningún archivo `.ts`.
6. En el navegador se ven líder, rasgos y prioridad, y se puede responder un evento.

**La historia**, que juzga Matías con el informe en la mano, sin umbral numérico:

7. Las corridas cuentan historias distintas.
8. Los eventos raros sorprenden: aparecen en pocas corridas, no en todas ni en ninguna.
9. Leer la línea de tiempo de una corrida da ganas de saber cómo sigue.

## Orden de trabajo

1. Grupos, rasgos, palancas, economía y azar por asunto.
2. Líder, relevo y prioridad.
3. Eventos, efectos y política.
4. Corridas en lote e informe, con la isla cargada. **Primera lectura con Matías.**
5. La estación, como prueba del motor.
6. Panel y tarjeta de evento en el navegador.

La lectura va antes que la interfaz porque es lo que dice si las mecánicas producen historias.

## Lo que queda a su criterio

Las fórmulas, los pesos y los umbrales iniciales, que se ajustan mirando corridas; cómo medir el parecido entre corridas, siempre que se explique en una línea; y los nombres exactos de los campos, siempre que se puedan escribir a mano.
