# WS-06 Motor de historias: plan de construcción

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un motor que hace vivir comunidades durante décadas a partir de archivos de datos, con la isla del muro como primer escenario y un comando que corre cien historias y las deja leer.

**Architecture:** `stepMonth` sigue siendo una función pura, armada con módulos chicos (economía, grupos, líder, relevo, eventos). El escenario declara rasgos, recuerdos, palancas y eventos, y zod los valida. El azar sale de la semilla, el mes, la comunidad y el asunto, no de una tira única. El lote usa las mismas funciones desde Node.

**Tech Stack:** TypeScript, zod 4, Vitest, React 19, Node 24 (ejecuta `.ts` sin compilar). Sin dependencias nuevas.

**Spec:** [2026-12-11-ws06-mecanicas-eventos-design.md](../specs/2026-12-11-ws06-mecanicas-eventos-design.md)

## Global Constraints

- Misma semilla y mismas decisiones, misma corrida, en Node y en el navegador.
- En `src/simulation/` solo se usan suma, resta, multiplicación, división y, de `Math`, `min`, `max`, `abs`, `floor`, `round` e `imul`.
- `src/simulation/`, `src/batch/` y `src/contracts/` no importan nada de `src/scenarios/`, salvo en pruebas `*.test.ts`. El comando vive en `scripts/`.
- El motor no contiene palabras de la isla ni textos que lea el jugador: los textos salen del escenario.
- Un escenario mal escrito se rechaza con archivo, campo y motivo.
- El estado es un dato plano: `structuredClone` y JSON lo conservan igual.
- TypeScript sin enums ni propiedades de parámetro (`erasableSyntaxOnly`); imports con extensión `.ts`.
- Identificadores en inglés y comentarios en español, como el resto del código. Las claves nuevas de los archivos de contenido van en español, como en el diseño. Las que ya existen (`factions`, `rules`) no se renombran.
- Cada tarea termina con `npx tsc -b`, `npm test` y `npm run lint` limpios, y la app abre.
- Commits con el email noreply y la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Una comunidad se queda sin gente (hambre o éxodo): no hay líder ni eventos, la corrida sigue y el informe la cuenta. → Tarea 2 y Tarea 8.
2. Se va o se extingue el grupo del líder: asume otro en el mismo mes y nadie conserva vínculos con el grupo que ya no está. → Tarea 3 y Tarea 5.
3. Un evento programado para un grupo que ya no existe: se omite y queda anotado, sin error. → Tarea 5.
4. El jugador responde dos veces, o responde un evento que no está esperando: se rechaza con el motivo y el estado no cambia. → Tarea 6.
5. Un texto del escenario trae `<`, `&` o un hueco mal escrito como `{grupos}`: el informe lo escapa, y el hueco se rechaza al validar. → Tarea 4 y Tarea 8.

## Mapa de archivos

| Archivo | Responsabilidad |
| --- | --- |
| `src/contracts/scenario.ts` | Forma completa del escenario, versión 2, y validación con referencias |
| `src/contracts/community.ts` | Esquemas de vocabulario, rasgos, recuerdos, palancas, grupos, líder, relevo, política |
| `src/contracts/events.ts` | Esquemas de eventos, condiciones y efectos, y `parseDatum` |
| `src/contracts/state.ts` | Estado versión 2 |
| `src/simulation/streams.ts` | Azar por asunto |
| `src/simulation/measure.ts` | Promedios y cuentas que se calculan del estado |
| `src/simulation/levers.ts` | Palancas |
| `src/simulation/economy.ts`, `groups.ts`, `leader.ts`, `generations.ts` | Un paso del mes cada uno |
| `src/simulation/conditions.ts`, `effects.ts`, `events.ts`, `policy.ts` | Eventos y decisiones |
| `src/simulation/text.ts` | Completar textos del escenario |
| `src/simulation/step.ts` | Orden del mes |
| `src/simulation/commands.ts` | Decisiones del jugador y repetición de una partida |
| `src/simulation/fixture.ts` | Escenario neutro para probar el motor: dos comunidades, rasgos `avaricia` y `firmeza`, recuerdo `puente` |
| `src/batch/run.ts`, `similarity.ts`, `report.ts` | Corridas, parecido e informe, sin tocar el disco |
| `scripts/simular.mjs` | Comando: argumentos y archivos |
| `src/scenarios/index.ts` | Lista de escenarios |
| `src/scenarios/isla-del-muro/*.json` | `scenario.json`, `familias.json`, `rasgos.json`, `eventos.json`, `map.json` |

---

### Task 1: Azar por asunto y frontera del motor

**Files:**
- Create: `src/simulation/streams.ts`, `src/simulation/streams.test.ts`, `src/simulation/boundary.test.ts`, `src/scenarios/index.ts`
- Modify: `src/simulation/step.ts`, `src/contracts/state.ts`, `src/simulation/step.test.ts`, `src/scenarios/isla-del-muro/index.ts`

**Interfaces:**
- Produces: `type Topic = 'cosecha' | 'nacimientos' | 'muertes' | 'hambre' | 'grupos' | 'lider' | 'relevo' | 'evento' | 'efectos' | 'politica'`; `stream(seed: number, month: number, factionId: string, topic: Topic): Random`; `scenarioIds: readonly string[]`; `loadScenario(id: string): Scenario`.
- `WorldState` pierde `rng`. `STATE_SCHEMA_VERSION` pasa a 2 y queda en 2 hasta el final del plan.

- [ ] **Step 1: Pruebas de `stream`.** Los mismos cuatro argumentos dan la misma secuencia; cambiar cualquiera de los cuatro la cambia; el promedio del primer valor en los meses 1 a 2000 está entre 0,45 y 0,55.
- [ ] **Step 2: Prueba de frontera.** Lee los fuentes con `import.meta.glob('../{simulation,batch,contracts}/**/*.ts', { query: '?raw', import: 'default', eager: true })`, descarta `*.test.ts`, y comprueba que ninguno contiene `scenarios/` en un import y que los de `simulation/` no usan `Math.` fuera de la lista permitida.
- [ ] **Step 3: Correr** `npx vitest run src/simulation`. Esperado: falla porque `streams.ts` no existe.
- [ ] **Step 4: Implementar** `stream` con ``createRandom(deriveSeed(seed, `${topic}:${factionId}:${month}`))`` y usarlo en `step.ts` en lugar de `rng`.
- [ ] **Step 5: `loadScenario`.** Con un ID desconocido lanza `No existe el escenario "x". Hay: isla-del-muro.` Los imports de JSON pasan a `with { type: 'json' }`, para que Node los acepte.
- [ ] **Step 6: Comprobar en Node** con `node -e "import('./src/scenarios/index.ts').then(m => console.log(m.loadScenario('isla-del-muro').name))"`. Esperado: `La isla del muro`.
- [ ] **Step 7: Todo en verde y commit** `WS-06: azar por asunto y frontera del motor`.

### Task 2: Grupos, rasgos, palancas y economía

**Files:**
- Create: `src/contracts/community.ts`, `src/simulation/{measure,levers,economy,groups,text,fixture}.ts`, pruebas de `levers`, `economy`, `groups`, `src/scenarios/isla-del-muro/{familias,rasgos}.json`, `src/scenarios/isla-del-muro/scenario.test.ts`
- Modify: `src/contracts/{scenario,state}.ts`, `src/simulation/step.ts`, `src/app/TimePanel.tsx`, `scenario.json`, pruebas existentes

**Interfaces:**
- Produces, en el escenario (`SCENARIO_SCHEMA_VERSION = 2`):

```ts
duracion: number                                  // años
vocabulario: { grupo: { uno: string; varios: string }; recurso: string; viviendas: string; textos: Record<TextKey, string> }
type TextKey = 'llegada' | 'vivienda' | 'hambre' | 'division' | 'extincion' | 'vacia' | 'asume' | 'muere' | 'depuesto' | 'relevo'
rasgos: { id: string; nombre: string; bajo: string; alto: string; reposo: number; desgaste: number }[]
recuerdos: { id: string; pregunta: string; interpretaciones: { id: string; nombre: string }[]; desgaste: number }[]
conexiones: { rasgo: string; palanca: Lever; en0: number; en100: number }[]
grupos: { dividirCon: number; vinculoHermano: number }
secretos: { id: string; texto: string }[]
// cada facción: start pierde population; suma
grupos: { id: string; nombre: string; miembros: number; rasgos: Record<string, number>; recuerdos: Record<string, Record<string, number>>; vinculos?: Record<string, number>; secreto?: string }[]
// rules suma
builderSharePriority: number
```

- Produces, en el estado:

```ts
interface GroupState { id: string; name: string; members: number; traits: Record<string, number>; memories: Record<string, Record<string, number>>; bonds: Record<string, number>; reserve: number; secret: string | null; marks: string[]; stirred: Record<string, number> }
interface FactionState { id: string; groups: GroupState[]; food: number; houses: number; buildProgress: number; priority: 'alimento' | 'construccion'; hungerMonth: number | null; marks: string[]; nextGroup: number }
interface HistoryEntry { id: string; month: number; kind: HistoryKind; factionId: string; text: string; groupId?: string; eventId?: string; optionId?: string }
```

- Produces, funciones: `populationOf(faction)`, `averageTraits(faction)`, `averageMemories(faction)`, `averageBond(faction, targetId)`, `monthsOfFood(faction, rules)`; `leverValue(scenario, lever, traits): number`; `stepEconomy(scenario, faction, month, seed): { faction: FactionState; starved: number; built: boolean }`; `stepGroups(scenario, faction, month, seed): { faction: FactionState; entries: HistoryEntry[] }`; `removeGroup(faction, groupId): FactionState`; `fillText(template: string, slots: Record<string, string>): string`.

**Palancas.** El valor es la base más la suma de las conexiones, interpoladas en línea recta, y recortado a los límites.

| Palanca | Base | Límites |
| --- | --- | --- |
| `desvio` | 0 | 0 a 0,5 |
| `trabajo` | 1 | 0,5 a 1,5 |
| `gasto-ritual` | 0 | 0 a 0,3 |
| `nacimientos` | 1 | 0,5 a 1,5 |
| `division` | `grupos.dividirCon` | 4 a 30 |
| `apoyo-lider` | 0 | −50 a 50 |

**Economía del mes.** Los constructores salen de toda la comunidad: con prioridad `alimento`, la regla actual (`builderShare`, solo si falta vivienda y hay reserva); con `construccion`, `builderSharePriority` mientras quede comida. Cada grupo produce según sus miembros que no construyen, la cosecha y `trabajo`; `desvio` manda una parte a su reserva. Cada grupo necesita `miembros × foodPerPerson × (1 + gasto-ritual)`. Si el depósito no alcanza, se reparte en proporción a la necesidad y cada grupo cubre el faltante con su reserva; lo que aun así falta, sin contar el gasto ritual, causa hambre con `starvation`. El depósito y cada reserva tienen como tope `storageMonths` meses de consumo.

- [ ] **Step 1: Pruebas de palancas.** Con `{ rasgo: 'avaricia', palanca: 'desvio', en0: 0, en100: 0.3 }`: avaricia 0 da 0, 50 da 0,15 y 100 da 0,3. Dos conexiones a la misma palanca se suman. Una suma de 0,9 se recorta a 0,5.
- [ ] **Step 2: Pruebas de economía**, con la muestra neutra:
  - un grupo con avaricia 100 termina el año con reserva y uno con avaricia 0 no;
  - con depósito vacío y cosecha 0, el grupo con reserva suficiente no pierde miembros y el que no tiene sí;
  - con prioridad `construccion` hay más viviendas a los 10 años que con `alimento`, con la misma semilla;
  - la cosecha de cada mes es igual aunque cambie la prioridad.
- [ ] **Step 3: Pruebas de grupos.** Un grupo que alcanza `division` se parte en dos cuya suma conserva los miembros; el nuevo copia rasgos, recuerdos y vínculos, queda sin secreto y tiene vínculo `vinculoHermano` con el original, en ambos sentidos. Un grupo con 0 miembros desaparece y nadie conserva su ID en `bonds`. Una comunidad sin grupos deja una sola entrada `vacia` y sigue corriendo 50 años.
- [ ] **Step 4: Pruebas de validación.** Se rechaza, con el campo en el mensaje: un grupo al que le falta un rasgo, un recuerdo que no suma 100, una conexión a un rasgo sin declarar, una palanca desconocida, un secreto sin declarar, un ID de grupo repetido en cualquier comunidad y un texto del vocabulario con un hueco desconocido. `validateScenario(input, sources?: Record<string, string>)` antepone el archivo: `familias.json › factions.0.grupos.2.rasgos.fe: falta`.
- [ ] **Step 5: Correr** las pruebas nuevas. Esperado: fallan.
- [ ] **Step 6: Implementar** contratos, módulos y la muestra. `step.ts` queda solo con el orden del mes. Los textos "desembarca", "termina una casa" y "pasa hambre" salen de `vocabulario.textos`.
- [ ] **Step 7: Cargar la isla** con las tablas del anexo A. Las dos comunidades arrancan con 30 personas, 90 de alimento y 4 casas.
- [ ] **Step 8: Prueba de la isla**: con las semillas 1 a 10 y sin eventos, en 50 años ninguna comunidad se extingue ni pasa de 250 personas. Si falla, se ajustan números de `rules`, no el motor.
- [ ] **Step 9: Panel**: la columna Gente usa `populationOf`. Todo en verde y commit `WS-06: grupos, rasgos, palancas y economía`.

### Task 3: Líder, relevo y prioridad

**Files:**
- Create: `src/simulation/{leader,generations,policy}.ts` y sus pruebas
- Modify: `src/contracts/{community,scenario,state}.ts`, `src/simulation/{step,fixture}.ts`, `scenario.json`, `familias.json`

**Interfaces:**
- Consumes: `averageTraits`, `averageBond`, `leverValue`, `stream`, `removeGroup`.
- Produces, en el escenario:

```ts
lider: { rasgos: string[]; edadInicial: [number, number]; mortalidad: { desde: number; anual: number }[]; apoyoMinimo: number; mesesSinApoyo: number }
relevo: { cadaAños: number; acercamiento: number; azar: number; desgasteVinculos: number; reavivadoAños: number }
politica: { pesoLider: number; azar: number; reservaComoda: number; construccion: Record<string, number> }
// cada facción suma
nombresLider: string[]
```

- Produces, en `FactionState`: `leader: { name: string; bornMonth: number; groupId: string } | null`, `lowSupportMonths: number`, `usedNames: string[]`.
- Produces, en `WorldState`: `decisions: Decision[]`, con `interface Decision { month: number; factionId: string; by: 'jugador' | 'politica' | 'guion'; kind: 'evento' | 'prioridad'; eventId?: string; optionId?: string; priority?: Priority }`.
- Produces, funciones: `electLeader(scenario, faction, month, seed, excludedGroupId?): FactionState`; `stepLeader(...)` y `stepGeneration(...)`, ambas `(scenario, faction, month, seed) => { faction; entries }`; `supportOf(scenario, faction): number`; `choosePriority(scenario, faction): Priority`; `affinityScore(scenario, faction, affinities: Record<string, number>): number`.

**Fórmulas.**
- Puntaje del candidato: promedio de `lider.rasgos` de su grupo, más la mitad del vínculo medio que le tienen los demás, pesado por miembros. En empate gana el primero de la lista.
- Apoyo: promedio por miembros de `vínculo con el grupo del líder + apoyo-lider`. El propio grupo cuenta 50 de vínculo. Por debajo de `apoyoMinimo` durante `mesesSinApoyo` meses seguidos, se lo depone y su grupo no puede asumir en esa elección, salvo que sea el único.
- Relevo, cuando el mes es múltiplo de `cadaAños × 12`: cada rasgo se mueve `acercamiento` hacia el promedio de la comunidad, después `desgaste` hacia su `reposo`, y suma un azar de ±`azar`. Cada recuerdo se mueve `desgaste` hacia el reparto parejo. Cada vínculo se mueve `desgasteVinculos` hacia 0. Lo que figura en `stirred` con menos de `reavivadoAños` años no se desgasta.
- Afinidad: suma de `peso × (mezcla − 50) / 50`, donde la mezcla es `pesoLider` del líder y el resto de la comunidad.
- Prioridad: con hambre en los últimos 12 meses, `alimento`. Si no, `construccion` cuando `(mesesDeComida − reservaComoda) / reservaComoda + 2 × (población / capacidad − 0,85) + afinidad(politica.construccion)` es mayor que 0.

- [ ] **Step 1: Pruebas de líder.** El primero sale del grupo con mejor puntaje. La misma semilla da el mismo nombre. Cuando muere, asume otro en el mismo mes, con dos entradas en el historial. Con apoyo bajo se lo depone en el mes `mesesSinApoyo`, no antes. Si su grupo desaparece, asume otro en el mismo mes. Si se agotan los nombres, se reutiliza el menos reciente. Una comunidad sin grupos tiene `leader: null`.
- [ ] **Step 2: Pruebas de relevo.** Antes de `cadaAños` no cambia nada. En el relevo, la dispersión de un rasgo entre grupos baja. Un recuerdo 90/5/5 con `desgaste` 0,5 queda cerca de 61,7/19,2/19,2 y suma 100. Un recuerdo reavivado hace un año queda igual.
- [ ] **Step 3: Pruebas de prioridad.** Con hambre reciente da `alimento`. Con mucha comida y casas llenas da `construccion`. La política la revisa en los meses múltiplos de 12 y en los de hambre, y anota la decisión solo cuando cambia.
- [ ] **Step 4: Correr** las pruebas. Esperado: fallan.
- [ ] **Step 5: Implementar** y conectar en `step.ts` en el orden del diseño: prioridad, economía, grupos, líder, relevo.
- [ ] **Step 6: Valores de la isla** del anexo A. Todo en verde y commit `WS-06: líder, relevo generacional y prioridad`.

### Task 4: Formato de los eventos

**Files:**
- Create: `src/contracts/events.ts`, `src/contracts/events.test.ts`
- Modify: `src/contracts/scenario.ts`, `src/simulation/fixture.ts`, `src/scenarios/isla-del-muro/index.ts` (une `eventos.json`, por ahora con la lista vacía)

**Interfaces:**
- Produces:

```ts
type Who = 'comunidad' | 'grupo' | 'otro' | 'lider'
type Condition = { todas: Condition[] } | { alguna: Condition[] } | { ninguna: Condition[] } | { dato: string; mayor?: number; menor?: number; es?: string | boolean }
type Effect =
  | { rasgo: string; de: Who; cambia: number }
  | { recuerdo: string; hacia: string; de: Who; cambia: number }
  | { vinculo: 'lider' | 'grupo' | 'otro' | 'otras-comunidades'; de?: Who; cambia: number }   // de: 'grupo' si falta
  | { 'meses-de-comida': number }
  | { viviendas: number }
  | { poblacion: number; de: Who }                  // fracción, de −1 a 1
  | { 'pasar-reserva': number; de?: Who }
  | { marca: string; de: Who; quitar?: boolean }
  | { secreto: string; de: Who }                    // plantar
  | { revelar: 'grupo' | 'otro' }                   // lo saca y deja la marca "revelado-<id>"
  | { irse: 'grupo' | 'otro' }
  | { deponer: true }
  | { programar: string; 'en-meses': [number, number] }
interface EventDef { id: string; toca: 'comunidad' | 'grupo' | 'par'; cuando?: Condition; peso: number; pesoPor?: { rasgo: string; en0: number; en100: number }; pausa: number; raro?: boolean; unaVez?: boolean; texto: string; opciones: OptionDef[] }
interface OptionDef { id: string; texto: string; relato: string; afines?: Record<string, number>; efectos: Effect[] }
interface Datum { subject: 'mundo' | 'comunidad' | 'lider' | 'grupo' | 'otro'; field: string; key?: string; part?: string }
parseDatum(path: string): Datum | null
// escenario: eventos: EventDef[]; sorteo: { comun: number; raro: number }
```

- Un evento con `peso: 0` solo ocurre si otro lo programa.
- `relato` es la frase que queda en la línea de tiempo cuando se elige esa opción.
- Huecos permitidos en textos: `{comunidad}`, `{lider}` y, según `toca`, `{grupo}` y `{otro}`.

**Datos que se pueden consultar.** `mes`, `año`; `comunidad.` + `meses-de-comida`, `poblacion`, `grupos`, `viviendas`, `ocupacion`, `meses-desde-hambre`, `prioridad`, `rasgo.<id>`, `recuerdo.<id>.<interpretación>`, `vinculo.otras-comunidades`, `marca.<nombre>`, `ocurrio.<evento>`; `lider.` + `edad`, `rasgo.<id>`; `grupo.` y `otro.` + `miembros`, `reserva`, `rasgo.<id>`, `recuerdo.<id>.<interpretación>`, `vinculo.lider`, `vinculo.otro`, `vinculo.otras-comunidades`, `marca.<nombre>`, `secreto`, `es-del-lider`. Sin hambre previa, `meses-desde-hambre` vale 9999. `mayor` y `menor` son estrictos. `secreto` con `es: true` pregunta si hay alguno.

- [ ] **Step 1: Pruebas.** El ejemplo `deposito-descubierto` del diseño, con `relato` agregado, se acepta en la muestra neutra. Cada uno de estos casos se rechaza con su ruta: dato inexistente; rasgo, recuerdo, interpretación o secreto sin declarar; `programar` un evento que no existe; `grupo` en un evento que toca a la comunidad; `otro` fuera de un par; efecto desconocido (`efecto desconocido "volar"`); efecto con dos claves; comparación sin `mayor`, `menor` ni `es`; `en-meses` al revés; hueco `{grupos}`; ID de evento u opción repetido; evento sin opciones.
- [ ] **Step 2: Correr** `npx vitest run src/contracts/events.test.ts`. Esperado: falla.
- [ ] **Step 3: Implementar.** El esquema de un efecto se elige por su clave principal, no con `z.union`, para que el error nombre el campo real.
- [ ] **Step 4: Todo en verde y commit** `WS-06: formato de eventos, condiciones y efectos`.

### Task 5: Eventos, efectos y política

**Files:**
- Create: `src/simulation/{conditions,effects,events}.ts` y sus pruebas
- Modify: `src/simulation/{policy,step,fixture}.ts`, `src/contracts/state.ts`

**Interfaces:**
- Consumes: todo lo de la Tarea 4; `affinityScore`, `electLeader`, `removeGroup`, `populationOf`.
- Produces:

```ts
interface EventTarget { groupId?: string; otherId?: string }
interface PendingEvent { factionId: string; eventId: string; target: EventTarget }
interface ScheduledEvent { eventId: string; month: number; target: EventTarget }
// FactionState suma: scheduled: ScheduledEvent[]; lastEvents: Record<string, number>
// WorldState suma: player: string | null; pending: PendingEvent | null; onceDone: string[]
interface ScriptedAnswer { factionId: string; eventId: string; optionId: string; month?: number }
evaluate(scenario, faction, month, target, condition): boolean
applyEffects(scenario, faction, target, effects, month, seed): FactionState
pickEvent(scenario, state, faction): { event: EventDef; target: EventTarget } | null
resolveEvent(scenario, state, pending, optionId, by): WorldState
chooseOption(scenario, faction, event, month, seed, script?): { optionId: string; by: 'politica' | 'guion' }
createInitialState(scenario, seed, player?: string | null): WorldState
stepMonth(scenario, state, script?: readonly ScriptedAnswer[]): StepResult
```

**Reglas.**
- Los eventos van al final del mes, cuando todas las comunidades terminaron lo demás. Como mucho, uno por comunidad y por mes.
- Un programado que vence va primero. Si hay varios, los otros pasan al mes siguiente. Si su grupo no existe o no cumple la condición, se omite, queda una entrada `omitido` y ese mes sigue el sorteo normal.
- Sorteo: una tirada contra `sorteo.raro`; si no sale, otra contra `sorteo.comun`. Dentro del mazo, por peso, entre los que cumplen condición y pausa. `unaVez` vale para toda la corrida, no por comunidad.
- Para `grupo` y `par`, el destinatario se sortea entre los que cumplen la condición. `par` son dos grupos distintos, en orden.
- Puntaje de cada opción: `affinityScore` más un azar de ±`politica.azar`. En empate gana la primera.
- `cambia` sobre un rasgo recorta a 0–100, y sobre un vínculo a −100–100. Sobre un recuerdo, mueve puntos hacia una interpretación y descuenta de las otras en proporción; siempre suma 100. `de: 'comunidad'` lo aplica a todos los grupos; `de: 'lider'`, al grupo del líder. Todo cambio anota el mes en `stirred`.
- `programar` guarda el mismo destinatario. El mes se sortea dentro de `en-meses`.

- [ ] **Step 1: Pruebas de condiciones.** Una por cada dato de la lista, más `todas`, `alguna` y `ninguna` anidadas, y los bordes estrictos: 2 no es menor que 2.
- [ ] **Step 2: Pruebas de efectos.** Una por cada efecto. Además: `irse` sobre el grupo del líder deja otro líder en el mismo mes; `irse` del último grupo deja la comunidad vacía sin error; un recuerdo 60/30/10 con +20 hacia el tercero queda 46,7/23,3/30.
- [ ] **Step 3: Pruebas de sorteo.** Se respeta la pausa. `unaVez` ocurre una vez aunque haya dos comunidades. `peso: 0` nunca sale sorteado. Un programado vencido ocurre en su mes. Con el grupo desaparecido, queda `omitido`.
- [ ] **Step 4: Pruebas de decisión.** Con firmeza 90 y `azar: 0`, se elige `echarlos`; con firmeza 10, `perdonar`. Una respuesta guionada gana a la política y se anota con `by: 'guion'`.
- [ ] **Step 5: Prueba de mundos paralelos (criterio 4).** Con la misma semilla y una sola respuesta guionada distinta, a los 50 años los rasgos difieren, y la secuencia de cosechas es idéntica mes a mes.
- [ ] **Step 6: Prueba del jugador.** Con `player` puesto, su evento queda en `pending` y las demás comunidades ya resolvieron el mes. `stepMonth` con un pendiente lanza error. `advanceMonths` se detiene en el mes del pendiente.
- [ ] **Step 7: Correr** las pruebas. Esperado: fallan.
- [ ] **Step 8: Implementar** los módulos y conectarlos al final de `step.ts`.
- [ ] **Step 9: Todo en verde y commit** `WS-06: eventos, efectos y política`.

### Task 6: Decisiones del jugador y repetición

**Files:**
- Create: `src/simulation/commands.ts`, `src/simulation/commands.test.ts`
- Modify: `src/contracts/messages.ts`, `src/worker/host.ts`, `src/worker/host.test.ts`

**Interfaces:**
- Produces: `answerEvent(scenario, state, eventId: string, optionId: string): DecisionResult`; `setPriority(scenario, state, priority: Priority): DecisionResult`; `type DecisionResult = { ok: true; state: WorldState } | { ok: false; error: string }`; `replay(scenario, seed, player, decisions, months): WorldState`.
- Comandos: `iniciar` suma `player?: string | null`; nuevos `{ type: 'responder-evento'; eventId; optionId }` y `{ type: 'fijar-prioridad'; priority }`.

- [ ] **Step 1: Pruebas de rechazo**, todas con el estado intacto: sin pendiente (`No hay ningún evento esperando respuesta.`); otro evento (`El evento que espera respuesta es "x".`); opción inexistente; segunda respuesta al mismo evento; `fijar-prioridad` sin jugador (`Nadie juega una comunidad en esta partida.`); `iniciar` con una comunidad que no existe.
- [ ] **Step 2: Pruebas del host.** Con un pendiente, el reloj no avanza y sigue solo después de la respuesta si no estaba en pausa. `avanzar-año` se detiene en el mes del evento. `avanzar-mes` con un pendiente se rechaza con `Hay un evento esperando respuesta.`
- [ ] **Step 3: Prueba de repetición.** Una partida con jugador, tres respuestas y un cambio de prioridad, pasada por `replay` con su registro, da un estado idéntico.
- [ ] **Step 4: Correr, implementar, todo en verde y commit** `WS-06: decisiones del jugador y repetición de partidas`.

### Task 7: La isla, con sus eventos

**Files:**
- Modify: `src/scenarios/isla-del-muro/eventos.json`, `scenario.test.ts`

- [ ] **Step 1: Pruebas.** El escenario tiene al menos 12 eventos comunes y 4 raros. En 30 corridas de 50 años: cada evento común ocurre en alguna; ninguna falla; en al menos 25 sobreviven las dos comunidades. Ningún efecto menciona el muro ni el contacto.
- [ ] **Step 2: Escribir los eventos** del anexo B, con textos provisorios en español rioplatense neutro, cortos y concretos. El texto cuenta lo que pasa; la opción es lo que se hace; el relato, lo que se recordará.
- [ ] **Step 3: Ajustar números** de `eventos.json` y `rules` hasta pasar las pruebas. Si hay que tocar un `.ts`, es una falla del motor: se corrige en un commit aparte con su prueba.
- [ ] **Step 4: Commit** `WS-06: eventos de la isla del muro`.

### Task 8: Corridas en lote e informe

**Files:**
- Create: `src/batch/{run,similarity,report}.ts` y sus pruebas, `scripts/simular.mjs`
- Modify: `src/contracts/state.ts`, `src/simulation/step.ts`, `package.json` (`"simular": "node scripts/simular.mjs"`), `.gitignore` (`corridas/`)

**Interfaces:**
- `YearSummary` pasa a tener, por comunidad: `population`, `groups`, `food`, `houses`, `traits`, `memories`, `bondToOthers`, `leader: string | null`, `priority`.
- Produces: `interface RunRecord { scenarioId: string; seed: number; years: number; summaries: YearSummary[]; history: HistoryEntry[]; decisions: Decision[] }`; `runOne(scenario, seed, years, script?): RunRecord`; `groupRuns(records): { groups: number[][]; loners: number[] }`, con índices; `renderReport(scenario, records): string`.

**Parecido.** Cada corrida es la lista de rasgos, recuerdos, vínculo con las otras y población del año final de cada comunidad, con cada medida llevada a 0–1 según el rango del lote. Se unen las más cercanas, de a pares, por distancia media (suma de diferencias absolutas), hasta que la menor distancia entre grupos supera 0,6 veces la distancia media del lote. Un grupo de menos de 3 corridas cuenta como "no se parecen a ninguna". En el informe se explica así: "Dos corridas se parecen cuando sus comunidades terminan con un carácter y una memoria cercanos".

- [ ] **Step 1: Pruebas de `runOne`.** Repetir una semilla da un registro idéntico. Pasarlo por JSON y volver lo conserva. Una corrida con una comunidad vacía llega al final.
- [ ] **Step 2: Pruebas de parecido.** Dos nubes separadas de 5 registros dan 2 grupos. Uno muy lejano queda en `loners`. Registros todos iguales dan 1 grupo. Un solo registro no falla.
- [ ] **Step 3: Pruebas del informe.** Contiene las seis secciones del diseño y el nombre de cada rasgo del escenario. Un texto `<b>&` aparece escapado. Cada corrida muestra su semilla y su línea de tiempo, sin entradas `omitido`. No carga nada de internet.
- [ ] **Step 4: Correr, implementar y pasar las pruebas.** El informe es un solo HTML, con las líneas de tiempo plegadas en `<details>`. Antes de dibujar las distribuciones, leer la skill `dataviz`.
- [ ] **Step 5: Comando.** `--escenario` (por defecto, `isla-del-muro`), `--corridas` (100), `--hasta` (la `duracion`), `--semilla` (primera; 1) y `--respuestas archivo.json`. Escribe `corridas/<escenario>/<semilla>.json` e `informe.html`, y muestra la ruta, el tiempo y el porcentaje de corridas con cada evento raro. Un argumento inválido sale con código 1 y un mensaje de una línea.
- [ ] **Step 6: Medir** `npm run simular`. Esperado: 100 corridas en menos de dos minutos. Repetir `--semilla 7 --corridas 1` da un JSON idéntico byte a byte.
- [ ] **Step 7: Mirar el informe en el navegador** y commit `WS-06: corridas en lote e informe`.

### ★ Primera lectura con Matías

Se frena acá. Abrir el informe con Matías y leer juntos. Los criterios 7, 8 y 9 del diseño los juzga él. Los cambios de textos, pesos y familias se hacen en los JSON y se vuelve a correr. No se sigue sin su palabra.

### Task 9: La estación, como prueba del motor

**Files:**
- Create: `src/scenarios/estacion/{index.ts,scenario.json,map.json,eventos.json,scenario.test.ts}`
- Modify: `src/scenarios/index.ts`

- [ ] **Step 1: Pruebas.** Con `duracion: 20`, una comunidad, 4 cuadrillas de 6, rasgos `disciplina`, `nostalgia` y `confianza`, recuerdo `naves` con `olvido`, `accidente` y `algo-paso`, 4 eventos comunes y 1 raro: valida; 20 corridas terminan; el informe nombra cuadrillas, aire y módulos, y no contiene "familia", "casa" ni "alimento".
- [ ] **Step 2: Escribir los datos.** El mapa es una región con un punto de llegada y sin muros.
- [ ] **Step 3: Comprobar el criterio 1.** `git diff --stat` solo muestra `src/scenarios/`. Si hizo falta tocar el motor, va en un commit anterior, con su prueba, y se lo cuenta a Matías.
- [ ] **Step 4: Commit** `WS-06: segundo escenario para probar el motor`.

### Task 10: Panel y tarjeta de evento

**Files:**
- Create: `src/app/CommunityPanel.tsx`, `src/app/EventCard.tsx`
- Modify: `src/app/{App,TimePanel}.tsx`, `src/app/useSimulation.ts`, `src/app/app.css`

**Interfaces:**
- Consumes: `snapshot.state.pending`, `averageTraits`, los comandos de la Tarea 6, `fillText`.
- `useSimulation` suma `restart(player: string | null): void`, que manda `iniciar` con `DEMO_SEED` y `reanudar`.

- [ ] **Step 1: Panel.** Por comunidad: líder con su edad, una barra por rasgo con sus extremos, y la prioridad. El botón para cambiarla aparece solo en la del jugador. Un selector "Mirar / Jugar con …" reinicia la partida; por defecto es Mirar, así la demo pública no se detiene. Las columnas de la tabla usan el vocabulario del escenario.
- [ ] **Step 2: Tarjeta.** Con un pendiente, muestra texto y opciones, sin números. Es un diálogo accesible: recibe el foco y se maneja con teclado. Al responder, desaparece y el tiempo sigue.
- [ ] **Step 3: Comprobar en el navegador**, en 1600×900 y en 375×812: mirar un año; jugar con el oeste hasta que llegue un evento, responderlo y ver cambiar las barras; cambiar la prioridad; sin errores en la consola y sin que el panel tape la aldea.
- [ ] **Step 4: Commit** `WS-06: líder, rasgos y eventos en pantalla`.

### Task 11: Cierre

- [ ] **Step 1: Documentos.** `BLUEPRINT.md`: azar por asunto, comandos y contratos nuevos. `MODULOS.md`: `src/batch/` y `scripts/simular.mjs`. `BACKLOG.md`: WS-06 hecha y la parte de WS-14 adelantada. `README.md`: cómo correr `npm run simular`.
- [ ] **Step 2: Recorrer los nueve criterios del diseño** y anotar en el PR cómo se comprobó cada uno.
- [ ] **Step 3: PR.** Se mergea y se publica solo cuando Matías lo diga.

---

## Anexo A. La isla: valores iniciales

Todo es provisorio y corregible en los JSON. Los apellidos son inventados y esperan los de Matías.

| Comunidad | Familia | Gente | Fe | Rencor | Apertura | Lealtad | Codicia | Coraje | Culpa: otra tribu / Dios / nosotros | Secreto |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Oeste | Tornel | 6 | 45 | 70 | 35 | 75 | 35 | 80 | 75 / 23 / 2 | — |
| Oeste | Brasca | 5 | 80 | 55 | 25 | 65 | 30 | 45 | 40 / 58 / 2 | — |
| Oeste | Ulmar | 5 | 40 | 60 | 45 | 40 | 75 | 50 | 70 / 28 / 2 | `bodega-cerrada` |
| Oeste | Veder | 5 | 55 | 85 | 20 | 60 | 45 | 65 | 88 / 11 / 1 | — |
| Oeste | Hosk | 4 | 50 | 35 | 75 | 50 | 40 | 60 | 50 / 42 / 8 | `sangre-mezclada` |
| Oeste | Rauda | 5 | 60 | 60 | 40 | 70 | 25 | 40 | 60 / 38 / 2 | — |
| Este | Sairé | 6 | 85 | 50 | 40 | 70 | 30 | 50 | 35 / 63 / 2 | — |
| Este | Omba | 5 | 60 | 75 | 30 | 80 | 35 | 75 | 78 / 20 / 2 | — |
| Este | Luané | 5 | 65 | 40 | 70 | 55 | 35 | 55 | 45 / 47 / 8 | — |
| Este | Tuma | 5 | 50 | 65 | 35 | 45 | 70 | 45 | 68 / 30 / 2 | — |
| Este | Nerei | 4 | 70 | 55 | 50 | 60 | 40 | 35 | 50 / 47 / 3 | `lo-vieron-venir` |
| Este | Caiú | 5 | 55 | 80 | 45 | 50 | 45 | 70 | 82 / 17 / 1 | — |

**Secretos.** `bodega-cerrada`: en la huida cargaron sus bienes y dejaron gente en la orilla. `lo-vieron-venir`: supieron antes que nadie que venía el desastre y se callaron. `sangre-mezclada`: tienen un antepasado de la otra tribu.

**Vínculos.** Entre familias de la misma comunidad, 20. Hacia la otra comunidad, `−rencor`.

**Conexiones.** Fe → `gasto-ritual` 0 a 0,08. Codicia → `desvio` 0 a 0,25. Lealtad → `apoyo-lider` −20 a 20 y `division` −3 a 3.

**Reposo y desgaste.** Rencor: 20 y 0,35. Fe: 50 y 0,1. Los demás: 50 y 0,05. Recuerdo del cataclismo: 0,3.

**Reglas.** `dividirCon` 12; `vinculoHermano` 50; `builderSharePriority` 0,25; `duracion` 50. Líder: rasgos lealtad y coraje; edad inicial de 32 a 50; mortalidad anual 0,01 desde 0, 0,04 desde 50, 0,12 desde 65 y 0,3 desde 80; `apoyoMinimo` −10; `mesesSinApoyo` 12. Relevo: cada 25 años; `acercamiento` 0,3; `azar` 8; `desgasteVinculos` 0,2; `reavivadoAños` 5. Política: `pesoLider` 0,6; `azar` 0,3; `reservaComoda` 4; `construccion` `{ lealtad: 0.2, codicia: -0.2 }`. Sorteo: `comun` 0,12; `raro` 0,0005, que da un evento raro cada dos corridas, más o menos. Doce nombres de líder por comunidad.

## Anexo B. La isla: eventos iniciales

| ID | Toca | Cuándo | Opciones y lo que mueven |
| --- | --- | --- | --- |
| `sequia` | comunidad | cualquier año | Racionar (−1 mes de comida, lealtad +3) · Ofrendar a la montaña (−2, fe +6) |
| `tormenta` | comunidad | más de 3 viviendas | Reparar entre todos (−1 vivienda, lealtad +4) · Cada familia lo suyo (−1 vivienda, codicia +4, lealtad −3) |
| `plaga` | comunidad | más de 3 meses de comida | Quemar el campo enfermo (−2 meses, coraje +3) · Salvar lo que se pueda (−1 mes; programa `plaga-vuelve`) |
| `verano-generoso` | comunidad | — | Fiesta (+1 mes, lealtad +4, vínculos +3) · Guardar todo (+3 meses, codicia +3) |
| `comida-escondida` | grupo | reserva mayor que 20 y menos de 2 meses de comida | Perdonar (pasa la mitad, vínculo con el líder +15) · Quitarles todo (pasa todo, vínculo −30) · Echarlos (se van, coraje +3, apertura −4) |
| `robo` | par | vínculo entre ellos menor que 10 | Juicio público (vínculo −15, lealtad +3) · Que lo arreglen entre ellos (vínculo −25; programa `venganza`) |
| `boda` | par | vínculo mayor que 25 | Una opción: vínculo +25 en ambos sentidos |
| `secreto-afuera` | grupo | tiene secreto | Escucharlos (revela, culpa hacia nosotros +15, apertura +4) · Hacerlos callar (revela, vínculos −25, rencor +5) |
| `otra-version` | grupo | desde el año 8 | Dejar que el anciano cuente (culpa hacia nosotros +12, rencor −6) · Que no confunda a los chicos (culpa a la otra tribu +10, lealtad +3) |
| `señal-en-la-montaña` | comunidad | pesa más con fe alta | Subir a rezar (fe +8, culpa al Dios +8) · Subir a mirar (apertura +6, coraje +4) · No mirar (fe −5) |
| `restos-en-la-playa` | comunidad | — | Enterrarlos con respeto (rencor −6, vínculo con la otra +5) · Quemarlos (rencor +7) · Guardarlos (marca `reliquia`, apertura +3) |
| `humo-del-otro-lado` | comunidad | pesa más con apertura alta | Contestar con humo (vínculo con la otra +8, apertura +5) · Reforzar la guardia (rencor +5, coraje +4) · No decirlo (marca `humo-callado`) |
| `plaga-vuelve` | comunidad | solo programado | Una opción: −3 meses de comida |
| `venganza` | par | solo programado, vínculo menor que 0 | Separarlos (lealtad −4) · Echar a los que empezaron (se va `grupo`) |
| `visitantes` (raro, una vez) | comunidad | desde el año 5 | Recibirlos (+10 % de gente, apertura +15, codicia +3) · Comerciar y despedirlos (+3 meses, apertura +5) · Rechazarlos (coraje +6, apertura −10) |
| `volver-a-la-isla-vieja` (raro) | grupo | lealtad del grupo menor que 45 | Dejarlos ir (se van, lealtad −5) · Convencerlos (vínculo con el líder +20, −1 mes de comida) |
| `cueva-pintada` (raro, una vez) | comunidad | — | Contarlo a todos (apertura +10, culpa hacia nosotros +10, fe −5) · Hacerla sagrada (fe +15) · Taparla (marca `cueva-tapada`, lealtad −3) |
| `enfermedad` (raro) | comunidad | más de 35 personas | Cuidar a todos (−12 % de gente, lealtad +10) · Aislar a los enfermos (−7 %, lealtad −10, codicia +5) |

Sin otra aclaración, los cambios de rasgos y recuerdos son de toda la comunidad, y la pausa es de 60 meses.
