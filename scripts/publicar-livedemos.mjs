// Compila la demo y la copia a la carpeta world-sandbox/ de un clon local del
// repositorio LiveDemos (WS-04). No hace commit ni push: eso queda a mano,
// para revisar qué se publica.
//
// Uso: npm run publicar -- <ruta al clon de LiveDemos>
import { execSync } from 'node:child_process'
import { cpSync, existsSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

const FOLDER = 'world-sandbox'
const target = process.argv[2]
if (!target) {
  console.error('Falta la ruta al clon de LiveDemos: npm run publicar -- <ruta>')
  process.exit(1)
}
const liveDemos = resolve(target)
if (!existsSync(join(liveDemos, '.git')) || !existsSync(join(liveDemos, 'index.html'))) {
  console.error(`${liveDemos} no parece un clon de LiveDemos (falta .git o index.html).`)
  process.exit(1)
}

execSync('npm run build', { stdio: 'inherit' })
const destination = join(liveDemos, FOLDER)
// Se reemplaza la carpeta entera: así no quedan archivos de compilaciones viejas.
rmSync(destination, { recursive: true, force: true })
cpSync('dist', destination, { recursive: true })
console.log(`Demo copiada en ${destination}. Revisá, commiteá y hacé push en LiveDemos.`)
