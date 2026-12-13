# Recursos dibujados

Los sprites y las texturas los dibujan Matías y Gippy en [Piskel](https://www.piskelapp.com/). El juego toma los PNG de `src/assets/`. Si un archivo existe, lo usa. Si no, sigue con la versión provisoria que dibuja el código. No hace falta tocar código para sumar un recurso: alcanza con poner el archivo con el nombre correcto.

La escala está fija: el juego se dibuja a la resolución de la pantalla y, en la vista de la aldea, cada píxel de un personaje ocupa un píxel de un monitor común (con el zoom al máximo, unos dos). Texturas y personajes comparten el mismo tamaño de píxel. La paleta está en `src/world-view/art/palette.ts` (cuadro de referencia visual, WS-18).

## Reglas para todo

- PNG con transparencia dura: cada píxel es opaco o transparente, sin bordes semitransparentes.
- Sin suavizado. Piskel dibuja así por defecto.
- Guardar también el archivo `.piskel` (en Piskel: *Save* → guardar como archivo) junto al PNG, con el mismo nombre. Así se puede volver a editar.
- Nombres en minúscula, con guiones y sin tildes ni espacios: `madera-1.png`, no `Madera 1.png`.
- **Colores de la paleta.** Usar los colores de la tabla de abajo, o tonos muy cercanos.
- **Sin ruido.** Nada de píxeles de colores al azar por toda la superficie: a la escala de la aldea se leen como suciedad. Mejor un color plano con pocos detalles puestos a propósito (unas matas, unas piedritas, las juntas de las tablas).

### Paleta

La luz es de atardecer: verdes apagados, tierra y madera cálidas, sombras hacia el violeta.

| Nombre | Color | Para qué |
| --- | --- | --- |
| pasto oscuro / pasto / pasto claro / pasto seco | `#41603f` `#64824a` `#8b9c58` `#a9a062` | Suelo y matas |
| hoja oscura / hoja / hoja clara | `#2b4a41` `#426848` `#6d8448` | Árboles |
| tierra oscura / tierra / tierra clara / arena | `#8d6a4a` `#b48f63` `#d0b182` `#d6bd8e` | Caminos, plaza y playa |
| barro oscuro / barro | `#4f3a30` `#7a5a42` | Barrancas y bordes de terraza |
| trigo / trigo oscuro | `#d8ac4e` `#8f6f35` | Campos |
| madera / madera oscura / revoque | `#9a7350` `#5e4436` `#d9cdb0` | Paredes, postes y vigas |
| paja / paja oscura | `#b9a27a` `#97805c` | Techos |
| piedra / piedra oscura | `#9a8f86` `#665d60` | El muro |
| roca oscura / roca / roca clara / nieve | `#554e5c` `#857b80` `#b5a8a2` `#e6dcd6` | La montaña |
| tinta | `#2a2228` | Puertas, juntas |
| agua honda / agua / agua clara / espuma | `#1d4560` `#2f6a80` `#6fa6a6` `#e4ddcb` | Mar y ríos |
| bruma / resplandor | `#d3a68c` `#eec08e` | Horizonte y cielo |

### Gramática del cuadro

1. Nada es recto, salvo lo construido: costa, huellas, bosques y terrazas tienen borde orgánico.
2. La luz cuenta algo: la hora, el clima, y la bruma que separa lo cercano de lo lejano.
3. Cada lugar muestra uso: humo, leña, ropa tendida, campos cercados, barro pisado.
4. Cada pueblo se reconoce por la silueta: casas largas con tirantes cruzados en el oeste, chozas redondas en el este.
5. El muro y la montaña dominan: cada cuadro muestra al menos uno.

## Personajes

Carpeta: `src/assets/personajes/<nombre>/`. Una carpeta por personaje, por ejemplo `src/assets/personajes/aldeana/`.

- **Lienzo:** 32 × 40 píxeles por cuadro (en Piskel, *Resize*). Los pies tocan el borde de abajo y quedan centrados.
- **Orientación:** de tres cuartos, **mirando a la izquierda**. El juego espeja el sprite cuando camina hacia la derecha.
- **Animaciones:** un archivo Piskel por animación, con estos nombres:

| Archivo | Qué muestra | ¿Obligatorio? |
| --- | --- | --- |
| `caminar-frente.png` | Caminando hacia la cámara | Sí. Sin este archivo el personaje no se usa. |
| `caminar-espalda.png` | Caminando de espaldas a la cámara | No. Si falta, se usa el frente. |
| `quieto-frente.png` | Parado, de frente | No. Si falta, se usa el primer cuadro de caminar. |
| `quieto-espalda.png` | Parado, de espaldas | No. Si falta, se usa quieto de frente. |

- **Cuadros:** los que haga falta; para caminar se sugieren 4. Cada cuadro dura 0,18 s.
- **Exportar:** *Export* → *PNG* → hoja de sprites en **una sola fila** (filas: 1, columnas: cantidad de cuadros). Queda una tira horizontal de 32 × 40 por cuadro. Una tira exportada al doble de tamaño (64 × 80 por cuadro) también funciona.

Cuando hay personajes dibujados, cada habitante de la aldea toma uno, siempre el mismo para la misma semilla. Mientras haya pocos, el juego les cambia el color de camisa, pelo y pantalón, y les suma un sombrero, una capucha, un atado de leña o un canasto.

## Texturas

Carpeta: `src/assets/texturas/`.

- **Lienzo:** 32 × 32 píxeles (16 × 16 para las hojas).
- **Repetible:** el borde izquierdo tiene que continuar en el derecho, y el de arriba en el de abajo, porque la textura se repite sobre la superficie.
- **Luz:** pintada desde arriba a la izquierda, suave. El juego agrega la luz de la escena por encima.

| Archivo | Dónde se usa |
| --- | --- |
| `pasto.png` | Suelo de toda la isla. El juego lo tiñe por zonas (oscuro, claro, seco, bosque), así que conviene pintarlo alrededor del tono medio |
| `camino.png` | Caminos y plaza de la aldea |
| `campo.png` | Campos sembrados; de lejos tiene que leerse dorado |
| `madera-1.png`, `madera-2.png`, `madera-3.png` | Paredes de las casas (tres variantes; la provisoria usa revoque claro con vigas) |
| `techo-1.png`, `techo-2.png`, `techo-3.png` | Techos de paja (una variante por cada pared) |
| `hojas.png` | Copas de los árboles, 16 × 16, **en grises**: el juego le pone a cada árbol su verde |

Los dibujos que quedan en una subcarpeta de `texturas/` no se usan. Ahí está `borradores/pasto.png`, la primera versión del pasto: tiene ruido en toda la superficie, así que se apartó para el cuadro de referencia. Si se vuelve a dibujar con la paleta, va otra vez en `texturas/`.

El muro, la montaña, las barrancas y el agua ya no usan texturas: el muro se arma piedra por piedra y lo demás lo pinta el juego con la paleta.

## Cómo verlo en el juego

1. Poner el PNG en su carpeta con el nombre de la tabla. Se puede subir por la web de GitHub (*Add file* → *Upload files*) o pasárselo a Matías.
2. Con `npm run dev` abierto, el juego lo toma al recargar la página.
3. Mirarlo en la aldea con *Ir a la aldea*. Si una textura no encaja al repetirse, se nota enseguida.
