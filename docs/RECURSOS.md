# Recursos dibujados

Los sprites y las texturas los dibujan Matías y Gippy en [Piskel](https://www.piskelapp.com/). El juego toma los PNG de `src/assets/`. Si un archivo existe, lo usa. Si no, sigue con la versión provisoria que dibuja el código. No hace falta tocar código para sumar un recurso: alcanza con poner el archivo con el nombre correcto.

La escala está fija: el juego se dibuja a 480 líneas y, con el zoom al máximo, cada píxel de un dibujo ocupa un píxel de pantalla. Texturas y personajes comparten el mismo tamaño de píxel. La paleta está en `src/world-view/art/palette.ts` (cuadro de referencia visual, WS-18).

## Reglas para todo

- PNG con transparencia dura: cada píxel es opaco o transparente, sin bordes semitransparentes.
- Sin suavizado. Piskel dibuja así por defecto.
- Guardar también el archivo `.piskel` (en Piskel: *Save* → guardar como archivo) junto al PNG, con el mismo nombre. Así se puede volver a editar.
- Nombres en minúscula, con guiones y sin tildes ni espacios: `madera-1.png`, no `Madera 1.png`.
- **Colores de la paleta.** Usar los colores de la tabla de abajo, o tonos muy cercanos.
- **Sin ruido.** Nada de píxeles de colores al azar por toda la superficie: a la escala de la aldea se leen como suciedad. Mejor un color plano con pocos detalles puestos a propósito (unas matas, unas piedritas, las juntas de las tablas).

### Paleta

| Nombre | Color | Para qué |
| --- | --- | --- |
| pasto oscuro / pasto / pasto claro | `#3f7a3a` `#5e9e44` `#8cc35a` | Suelo y matas |
| hoja oscura / hoja | `#2c5a34` `#467f3c` | Árboles |
| tierra oscura / tierra / tierra clara | `#9a7448` `#c9a46a` `#e4cc94` | Caminos y plaza |
| barro oscuro / barro | `#5c3e28` `#7d5838` | Paredes de los escalones, troncos |
| trigo / trigo oscuro | `#e2b84a` `#a8822e` | Campos |
| madera / revoque | `#b08858` `#e8dcc0` | Paredes de las casas |
| teja roja / teja naranja / pizarra | `#b4502f` `#d88a3c` `#5f6b8a` | Techos |
| piedra | `#9c968a` | El muro |
| tinta | `#2a2018` | Puertas, juntas |
| agua / bruma | `#3b7fa8` `#bcd6e2` | Mar y cielo |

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

Cuando hay personajes dibujados, cada habitante de la aldea toma uno, siempre el mismo para la misma semilla.

## Texturas

Carpeta: `src/assets/texturas/`.

- **Lienzo:** 32 × 32 píxeles (16 × 16 para las hojas).
- **Repetible:** el borde izquierdo tiene que continuar en el derecho, y el de arriba en el de abajo, porque la textura se repite sobre la superficie.
- **Luz:** pintada desde arriba a la izquierda, suave. El juego agrega la luz de la escena por encima.

| Archivo | Dónde se usa |
| --- | --- |
| `pasto.png` | Suelo de todas las regiones y cara de arriba de las casillas |
| `camino.png` | Caminos y plaza de la aldea |
| `campo.png` | Campos sembrados; de lejos tiene que leerse dorado |
| `tierra.png` | Paredes de los escalones del terreno; conviene que tenga vetas horizontales |
| `piedra-muro.png` | El muro |
| `madera-1.png`, `madera-2.png`, `madera-3.png` | Paredes de las casas (tres variantes; la provisoria usa revoque claro con vigas) |
| `techo-1.png`, `techo-2.png`, `techo-3.png` | Techos (una variante por cada pared) |
| `hojas.png` | Copas de los árboles, 16 × 16, **en grises**: el juego le pone a cada árbol su verde |

Los dibujos que quedan en una subcarpeta de `texturas/` no se usan. Ahí está `borradores/pasto.png`, la primera versión del pasto: tiene ruido en toda la superficie, así que se apartó para el cuadro de referencia. Si se vuelve a dibujar con la paleta, va otra vez en `texturas/`.

## Cómo verlo en el juego

1. Poner el PNG en su carpeta con el nombre de la tabla. Se puede subir por la web de GitHub (*Add file* → *Upload files*) o pasárselo a Matías.
2. Con `npm run dev` abierto, el juego lo toma al recargar la página.
3. Mirarlo en la aldea con *Ir a la aldea*. Si una textura no encaja al repetirse, se nota enseguida.
