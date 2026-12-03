// 3D-Darstellung: Ring, Materialien, Verdeckung durch den Finger, Vorschaubilder.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PROCEDURAL } from './proceduralRings.js';

export const METALS = {
  gelbgold:  { label: 'Gelbgold',  color: 0xf3c56b, roughness: 0.16 },
  weissgold: { label: 'Weißgold',  color: 0xe9e7e2, roughness: 0.13 },
  rosegold:  { label: 'Roségold',  color: 0xf0b39a, roughness: 0.16 },
  platin:    { label: 'Platin',    color: 0xd2d3d4, roughness: 0.2 },
};

const STONE_NAME = /diamond|stone|stein|brillant/i;

function createEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  pmrem.dispose();
  return tex;
}

function createMaterials() {
  const metal = new THREE.MeshPhysicalMaterial({
    metalness: 1, roughness: 0.15, clearcoat: 0.25, clearcoatRoughness: 0.08, envMapIntensity: 1.35,
  });
  // Echtzeit-Näherung für Diamanten: spiegelnde Facetten + leichtes Farbspiel (Iridescence)
  const stone = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 1, roughness: 0.02, flatShading: true,
    iridescence: 0.7, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 600,
envMapIntensity: 2.6,
  });
  return { metal, stone };
}

function applyMetal(material, key) {
  const m = METALS[key] ?? METALS.gelbgold;
  material.color.setHex(m.color);
  material.roughness = m.roughness;
}

// Innenradius aus den Metall-Vertices: kleinster Abstand zur Ringachse (Y)
function measureInnerRadius(object) {
  object.updateMatrixWorld(true);
  let min = Infinity;
  const v = new THREE.Vector3();
  object.traverse((o) => {
    if (!o.isMesh || STONE_NAME.test(o.name)) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      min = Math.min(min, Math.hypot(v.x, v.z));
    }
  });
  return Number.isFinite(min) ? min : 9;
}

export class RingScene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.scene = new THREE.Scene();
    this.scene.environment = createEnvironment(this.renderer);
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(0.4, 1, 1);
    this.scene.add(key);

    // Orthografische Kamera in Bildschirm-Pixeln (X rechts, Y nach oben, Z zur Kamera)
    this.camera = new THREE.OrthographicCamera(0, 1, 0, -1, -1e5, 1e5);

    // anchor: Lage am Finger (Pixel), holder: Ring in mm
    this.anchor = new THREE.Group();
    this.anchor.matrixAutoUpdate = false;
    this.anchor.visible = false;
    this.scene.add(this.anchor);
    this.holder = new THREE.Group();
    this.anchor.add(this.holder);

    // Unsichtbarer Zylinder als Finger: verdeckt die Rückseite des Rings
    this.occluder = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 48, 1, true),
      new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }),
    );
    this.occluder.renderOrder = -1;
    this.anchor.add(this.occluder);

    this.materials = createMaterials();
    this.loader = new GLTFLoader();
    this.cache = new Map();
    this.current = null;
    this.metalKey = 'gelbgold';
    applyMetal(this.materials.metal, this.metalKey);
  }

  async getRing(item) {
    if (this.cache.has(item.id)) return this.cache.get(item.id);
    let object;
    if (item.type === 'glb') {
      object = (await this.loader.loadAsync(item.url)).scene;
    } else {
      const build = PROCEDURAL[item.build];
      if (!build) throw new Error(`Unbekannter Demo-Ring: ${item.build}`);
      object = build();
    }
    if (item.rotationDeg) object.rotation.set(...item.rotationDeg.map((d) => THREE.MathUtils.degToRad(d)));

    object.traverse((o) => {
      if (!o.isMesh) return;
      const isStone = STONE_NAME.test(o.name) || STONE_NAME.test(o.parent?.name ?? '');
      o.material = isStone ? this.materials.stone : this.materials.metal;
    });

    const wrapper = new THREE.Group();
    wrapper.add(object);
    const entry = { object: wrapper, innerRadius: item.innerRadiusMM ?? measureInnerRadius(wrapper) };
    this.cache.set(item.id, entry);
    return entry;
  }

  async setRing(item) {
    const entry = await this.getRing(item);
    if (this.current) this.holder.remove(this.current.object);
    this.holder.add(entry.object);
    this.current = entry;
    const r = entry.innerRadius * 0.97;
    this.occluder.scale.set(r, 70, r);
    return entry;
  }

  setMetal(key) {
    this.metalKey = key;
    applyMetal(this.materials.metal, key);
  }

  setExposure(value) { this.renderer.toneMappingExposure = value; }

  /** pose aus computeRingPose() oder null zum Ausblenden */
  setPose(pose) {
    if (!pose || !this.current) { this.anchor.visible = false; return; }
    const m = this.anchor.matrix;
    m.makeBasis(pose.x, pose.y, pose.z);
    m.scale(new THREE.Vector3(pose.scale, pose.scale, pose.scale));
    m.setPosition(pose.position);
    this.anchor.matrixWorldNeedsUpdate = true;
    this.anchor.visible = true;
  }

  resize(width, height) {
    this.renderer.setSize(width, height, false);
    Object.assign(this.camera, { left: 0, right: width, top: 0, bottom: -height });
    this.camera.updateProjectionMatrix();
  }

  render() { this.renderer.render(this.scene, this.camera); }

  /** Erzeugt Vorschaubilder (Data-URLs) für alle Ringe im jeweiligen Standard-Metall. */
  async renderThumbnails(items, size = 256) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(size, size);
    r.setClearColor(0x000000, 0);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    scene.environment = createEnvironment(r);
    const light = new THREE.DirectionalLight(0xffffff, 1.4);
    light.position.set(0.4, 1, 1);
    scene.add(light);
    const cam = new THREE.PerspectiveCamera(28, 1, 1, 1000);
    const urls = {};
    const previousMetal = this.metalKey;
    try {
      for (const item of items) {
        const { object } = await this.getRing(item);
        const clone = object.clone();
        clone.rotation.set(-Math.PI / 2 + 0.55, 0.45, 0); // Produktansicht: Ring steht, Steine oben
        scene.add(clone);
        const sphere = new THREE.Box3().setFromObject(clone).getBoundingSphere(new THREE.Sphere());
        cam.position.copy(sphere.center).add(new THREE.Vector3(0, 0, sphere.radius * 4.3));
        cam.lookAt(sphere.center);
        applyMetal(this.materials.metal, item.defaultMetal ?? previousMetal);
        r.render(scene, cam);
        urls[item.id] = r.domElement.toDataURL('image/png');
        scene.remove(clone);
      }
    } finally {
      applyMetal(this.materials.metal, previousMetal);
      r.dispose();
      r.forceContextLoss();
    }
    return urls;
  }
}
