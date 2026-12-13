import * as THREE from 'three'

/** Adelanto hacia la cámara al medir profundidad, para que el suelo no corte los pies. */
const DEPTH_LIFT = 0.03

export interface CharacterMaterials {
  /** Tamaño del dibujo en píxeles; lo comparten todos los personajes. */
  resolution: THREE.Vector2
  body(): THREE.SpriteMaterial
  /** Silueta plana que se ve solo donde algo tapa al personaje. */
  hidden(): THREE.SpriteMaterial
}

/**
 * Sprites apoyados en la grilla de píxeles: la esquina cae siempre en un píxel
 * entero, así al caminar se ve siempre el mismo dibujo. La profundidad se mide
 * como si el personaje estuviera parado; si no, el sprite se recuesta hacia
 * atrás y las paredes le cortan la cabeza.
 */
export function createCharacterMaterials(): CharacterMaterials {
  const resolution = new THREE.Vector2(1, 1)
  const snap = (material: THREE.SpriteMaterial, flat: boolean) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uResolution = { value: resolution }
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'uniform vec2 uResolution;\nvoid main() {').replace(
        'gl_Position = projectionMatrix * mvPosition;',
        `vec4 feet = projectionMatrix * modelViewMatrix[3];
        vec2 size = floor(scale * vec2(projectionMatrix[0][0], projectionMatrix[1][1]) / feet.w * 0.5 * uResolution + 0.5);
        vec2 origin = floor((feet.xy / feet.w * 0.5 + 0.5) * uResolution + 0.5) - vec2(floor(size.x * 0.5), 0.0);
        vec2 corner = origin + (position.xy + 0.5) * size;
        vec4 standing = modelViewMatrix[3] + viewMatrix * vec4(0.0, (position.y + 0.5) * scale.y, 0.0, 0.0);
        standing.z += ${DEPTH_LIFT};
        standing = projectionMatrix * standing;
        gl_Position = vec4((corner / uResolution * 2.0 - 1.0) * feet.w, standing.z / standing.w * feet.w, feet.w);`,
      )
      if (flat) shader.fragmentShader = shader.fragmentShader.replace('outgoingLight = diffuseColor.rgb;', 'outgoingLight = diffuse;')
    }
    material.customProgramCacheKey = () => (flat ? 'personaje-oculto' : 'personaje')
    return material
  }
  return {
    resolution,
    body: () => snap(new THREE.SpriteMaterial({ alphaTest: 0.5 }), false),
    hidden: () =>
      snap(new THREE.SpriteMaterial({ color: 0x2a2238, opacity: 0.45, alphaTest: 0.25, depthFunc: THREE.GreaterDepth, depthWrite: false }), true),
  }
}
