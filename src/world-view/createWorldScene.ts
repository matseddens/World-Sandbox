import * as THREE from 'three'

export interface WorldScene {
  dispose(): void
}

/**
 * Escena provisoria de WS-01: comprueba que Three.js dibuja dentro de la app.
 * La isla real, sus costas y el muro se modelan con datos de escenario en WS-02.
 */
export function createWorldScene(container: HTMLElement): WorldScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0d1b24)

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100)
  camera.position.set(0, 9, 12)
  camera.lookAt(0, 0, 0)

  scene.add(new THREE.HemisphereLight(0xdfe8f0, 0x2a3a44, 1.2))
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.6)
  sun.position.set(5, 10, 4)
  scene.add(sun)

  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(30, 48),
    new THREE.MeshLambertMaterial({ color: 0x1f4a5c }),
  )
  sea.rotation.x = -Math.PI / 2
  scene.add(sea)

  const island = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 4, 0.6, 9),
    new THREE.MeshLambertMaterial({ color: 0xc9b27c, flatShading: true }),
  )
  island.position.y = 0.3
  scene.add(island)

  const resize = () => {
    const { clientWidth, clientHeight } = container
    if (clientWidth === 0 || clientHeight === 0) return
    renderer.setSize(clientWidth, clientHeight)
    camera.aspect = clientWidth / clientHeight
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(container)
  resize()

  renderer.setAnimationLoop((time) => {
    island.rotation.y = time * 0.0002
    renderer.render(scene, camera)
  })

  return {
    dispose() {
      renderer.setAnimationLoop(null)
      observer.disconnect()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose()
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          materials.forEach((material) => material.dispose())
        }
      })
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
