import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { buildShelf } from './alu/buildShelf.js'
import { specToEngineConfig } from './spec.js'

export function createViewer (container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#eef0f2')

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
  camera.position.set(2.5, 2, 4)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.set(0, 0.7, 0)
  controls.enableDamping = true
  controls.dampingFactor = 0.08

  scene.add(new THREE.AmbientLight(0xffffff, 0.7))

  const sun = new THREE.DirectionalLight(0xffffff, 1.6)
  sun.position.set(4, 7, 5)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -4
  sun.shadow.camera.right = 4
  sun.shadow.camera.top = 5
  sun.shadow.camera.bottom = -2
  sun.shadow.camera.far = 25
  sun.shadow.bias = -0.0005
  scene.add(sun)

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.MeshStandardMaterial({ color: '#e2e6e9', roughness: 1, metalness: 0 })
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  const grid = new THREE.GridHelper(10, 20, '#c8ced4', '#d8dde1')
  grid.position.y = 0.001
  scene.add(grid)

  let current = null

  function resize () {
    const w = container.clientWidth || 800
    const h = container.clientHeight || 520
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)

  let raf = 0
  function tick () {
    raf = requestAnimationFrame(tick)
    controls.update()
    renderer.render(scene, camera)
  }
  tick()

  // Caller validates the spec first; apply only builds and frames it.
  function apply (spec) {
    if (current) {
      scene.remove(current.group)
      current.dispose()
      current = null
    }
    const built = buildShelf(specToEngineConfig(spec), false)
    current = built
    scene.add(built.group)
    const { W, H } = built.bounds
    const size = Math.max(W, H)
    const distance = size * 2.2
    const dir = new THREE.Vector3(W * 0.9, H * 0.9, size * 1.6).normalize()
    controls.target.set(0, H / 2, 0)
    camera.position.copy(controls.target).addScaledVector(dir, distance)
    controls.update()
    return built.bounds
  }

  function dispose () {
    cancelAnimationFrame(raf)
    window.removeEventListener('resize', resize)
    if (current) {
      scene.remove(current.group)
      current.dispose()
      current = null
    }
    controls.dispose()
    renderer.dispose()
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement)
    }
  }

  return { apply, dispose }
}

