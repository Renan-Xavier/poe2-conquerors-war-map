"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Compass, Flame, Maximize2, Minimize2, Minus, Moon, Plus, RotateCcw } from "lucide-react";
import { buildUniqueEdges, computeChokepoints, getFrontlineIndices } from "@/lib/tactics";
import {
  buildPathCurvePoints,
  computeCastleWorldPositions,
  createBiomeField,
  generateSceneryProps,
  sampleTerrainPoint,
  WATER_LEVEL,
  WORLD_SIZE,
} from "@/lib/terrain3d";
import { FACTION_THEME } from "@/lib/theme";
import type { Castle, Faction } from "@/lib/types";
import type { MapLayerMode } from "./WarMapCanvas";

interface WarMap3DCanvasProps {
  castles: Castle[];
  selectedCastleIndex: number | null;
  onSelectCastle: (index: number) => void;
  layerMode: MapLayerMode;
  factionFilter: Faction | "ALL";
  frontlineOnly: boolean;
  flagsOnly: boolean;
  searchQuery: string;
  heatmap?: Record<string, number>;
  heightClass?: string;
}

interface HoverState {
  castle: Castle;
  x: number;
  y: number;
}

function layerHexColor(
  castle: Castle,
  layerMode: MapLayerMode,
  maxCommanders: number,
  heatmap: Record<string, number>,
  maxHeat: number
): number {
  if (layerMode === "strength") {
    if (castle.relativeStrength < 0.25) return 0xef4444;
    if (castle.relativeStrength < 0.55) return 0xf59e0b;
    if (castle.relativeStrength < 0.85) return 0x22c55e;
    return 0x38bdf8;
  }
  if (layerMode === "commanders") {
    const r = castle.commanders / maxCommanders;
    return r < 0.33 ? 0x3b82f6 : r < 0.66 ? 0xf59e0b : 0xef4444;
  }
  if (layerMode === "heatmap") {
    const hits = heatmap[String(castle.index)] ?? 0;
    if (hits === 0) return 0x475569;
    const r = hits / maxHeat;
    return r < 0.33 ? 0x3b82f6 : r < 0.66 ? 0xf59e0b : 0xef4444;
  }
  if (castle.faction === "Ezomyte") return 0x4ea8de;
  if (castle.faction === "Maraketh") return 0xe09f3e;
  if (castle.faction === "Karui") return 0xd64545;
  return 0x8b949e;
}

interface SharedCastleAssets {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  // Reusable geometries
  plinthGeo: THREE.CylinderGeometry;
  stoneWallGeo: THREE.BoxGeometry;
  stoneTowerGeo: THREE.CylinderGeometry;
  stoneKeepGeo: THREE.BoxGeometry;
  archPillarGeo: THREE.BoxGeometry;
  brazierGeo: THREE.CylinderGeometry;
  fireConeGeo: THREE.ConeGeometry;
  bannerGeo: THREE.BoxGeometry;
  domeGeo: THREE.SphereGeometry;
  smallDomeGeo: THREE.SphereGeometry;
  timberBaseGeo: THREE.BoxGeometry;
  timberRoofGeo: THREE.ConeGeometry;
  runeDiscGeo: THREE.RingGeometry;
  runeCoreGeo: THREE.CircleGeometry;
  hitSphereGeo: THREE.SphereGeometry;
  siegeRingGeo: THREE.RingGeometry;
  // Shared materials
  ezStoneMat: THREE.MeshStandardMaterial;
  ezDarkStoneMat: THREE.MeshStandardMaterial;
  ezBannerMat: THREE.MeshStandardMaterial;
  maSandstoneMat: THREE.MeshStandardMaterial;
  maDomeMat: THREE.MeshStandardMaterial;
  maBannerMat: THREE.MeshStandardMaterial;
  kaRockMat: THREE.MeshStandardMaterial;
  kaTimberMat: THREE.MeshStandardMaterial;
  kaRoofMat: THREE.MeshStandardMaterial;
  kaBannerMat: THREE.MeshStandardMaterial;
  brazierMat: THREE.MeshStandardMaterial;
  fireMat: THREE.MeshBasicMaterial;
  bloodMoonMat: THREE.MeshBasicMaterial;
  siegeFireMat: THREE.MeshBasicMaterial;
  invisibleHitMat: THREE.MeshBasicMaterial;
}

function createSharedCastleAssets(): SharedCastleAssets {
  const plinthGeo = new THREE.CylinderGeometry(1.45, 1.85, 0.7, 7);
  const stoneWallGeo = new THREE.BoxGeometry(1.75, 0.85, 1.5);
  const stoneTowerGeo = new THREE.CylinderGeometry(0.32, 0.38, 1.45, 6);
  const stoneKeepGeo = new THREE.BoxGeometry(1.35, 1.3, 0.72);
  const archPillarGeo = new THREE.BoxGeometry(0.24, 0.75, 0.28);
  const brazierGeo = new THREE.CylinderGeometry(0.34, 0.24, 0.22, 8);
  const fireConeGeo = new THREE.ConeGeometry(0.26, 0.65, 6);
  const bannerGeo = new THREE.BoxGeometry(0.2, 0.88, 0.05);
  const domeGeo = new THREE.SphereGeometry(0.68, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const smallDomeGeo = new THREE.SphereGeometry(0.34, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const timberBaseGeo = new THREE.BoxGeometry(1.45, 0.9, 1.25);
  const timberRoofGeo = new THREE.ConeGeometry(1.05, 0.95, 4);
  const runeDiscGeo = new THREE.RingGeometry(0.45, 0.68, 20);
  const runeCoreGeo = new THREE.CircleGeometry(0.42, 16);
  const hitSphereGeo = new THREE.SphereGeometry(2.15, 8, 8);
  const siegeRingGeo = new THREE.RingGeometry(1.85, 2.25, 24);

  const ezStoneMat = new THREE.MeshStandardMaterial({
    color: 0x525861,
    roughness: 0.88,
    metalness: 0.12,
    flatShading: true,
  });
  const ezDarkStoneMat = new THREE.MeshStandardMaterial({
    color: 0x343942,
    roughness: 0.92,
    metalness: 0.1,
    flatShading: true,
  });
  const ezBannerMat = new THREE.MeshStandardMaterial({
    color: 0x3b6fd8,
    emissive: 0x16316b,
    emissiveIntensity: 0.5,
    roughness: 0.7,
  });

  const maSandstoneMat = new THREE.MeshStandardMaterial({
    color: 0x9c6658,
    roughness: 0.85,
    metalness: 0.08,
    flatShading: true,
  });
  const maDomeMat = new THREE.MeshStandardMaterial({
    color: 0xb67668,
    roughness: 0.72,
    metalness: 0.18,
    flatShading: true,
  });
  const maBannerMat = new THREE.MeshStandardMaterial({
    color: 0xe09f3e,
    emissive: 0x5c360b,
    emissiveIntensity: 0.55,
    roughness: 0.65,
  });

  const kaRockMat = new THREE.MeshStandardMaterial({
    color: 0x4b4640,
    roughness: 0.94,
    metalness: 0.05,
    flatShading: true,
  });
  const kaTimberMat = new THREE.MeshStandardMaterial({
    color: 0x6f472b,
    roughness: 0.86,
    metalness: 0.06,
    flatShading: true,
  });
  const kaRoofMat = new THREE.MeshStandardMaterial({
    color: 0x4c2d19,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });
  const kaBannerMat = new THREE.MeshStandardMaterial({
    color: 0xc93b3b,
    emissive: 0x521111,
    emissiveIntensity: 0.55,
    roughness: 0.65,
  });

  const brazierMat = new THREE.MeshStandardMaterial({
    color: 0x26262a,
    roughness: 0.7,
    metalness: 0.6,
  });
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xff8c2b });
  const bloodMoonMat = new THREE.MeshBasicMaterial({
    color: 0xdc2626,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const siegeFireMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const invisibleHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  return {
    geometries: [
      plinthGeo,
      stoneWallGeo,
      stoneTowerGeo,
      stoneKeepGeo,
      archPillarGeo,
      brazierGeo,
      fireConeGeo,
      bannerGeo,
      domeGeo,
      smallDomeGeo,
      timberBaseGeo,
      timberRoofGeo,
      runeDiscGeo,
      runeCoreGeo,
      hitSphereGeo,
      siegeRingGeo,
    ],
    materials: [
      ezStoneMat,
      ezDarkStoneMat,
      ezBannerMat,
      maSandstoneMat,
      maDomeMat,
      maBannerMat,
      kaRockMat,
      kaTimberMat,
      kaRoofMat,
      kaBannerMat,
      brazierMat,
      fireMat,
      bloodMoonMat,
      siegeFireMat,
      invisibleHitMat,
    ],
    plinthGeo,
    stoneWallGeo,
    stoneTowerGeo,
    stoneKeepGeo,
    archPillarGeo,
    brazierGeo,
    fireConeGeo,
    bannerGeo,
    domeGeo,
    smallDomeGeo,
    timberBaseGeo,
    timberRoofGeo,
    runeDiscGeo,
    runeCoreGeo,
    hitSphereGeo,
    siegeRingGeo,
    ezStoneMat,
    ezDarkStoneMat,
    ezBannerMat,
    maSandstoneMat,
    maDomeMat,
    maBannerMat,
    kaRockMat,
    kaTimberMat,
    kaRoofMat,
    kaBannerMat,
    brazierMat,
    fireMat,
    bloodMoonMat,
    siegeFireMat,
    invisibleHitMat,
  };
}

function buildFactionFortressGroup(
  castle: Castle,
  assets: SharedCastleAssets,
  runeColor: number,
  isChokepoint: boolean
): {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  runeMat: THREE.MeshBasicMaterial;
  flames: THREE.Mesh[];
  flagRing: THREE.Mesh | null;
} {
  const group = new THREE.Group();
  const flames: THREE.Mesh[] = [];

  // Scale subtly by commanders so major strongholds look grander
  const s = 0.92 + Math.min(0.45, Math.sqrt(castle.commanders) * 0.032) + (isChokepoint ? 0.12 : 0);
  group.scale.setScalar(s);

  if (castle.faction === "Ezomyte") {
    // Dark stone mountain bastion with triple-arched keep, central courtyard brazier & blue banners
    const plinth = new THREE.Mesh(assets.plinthGeo, assets.ezDarkStoneMat);
    plinth.position.y = 0.25;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const wall = new THREE.Mesh(assets.stoneWallGeo, assets.ezStoneMat);
    wall.position.set(0, 0.85, 0.05);
    wall.castShadow = true;
    group.add(wall);

    const keep = new THREE.Mesh(assets.stoneKeepGeo, assets.ezStoneMat);
    keep.position.set(0, 1.45, -0.45);
    keep.castShadow = true;
    group.add(keep);

    for (const [tx, tz] of [
      [-0.82, 0.65],
      [0.82, 0.65],
      [-0.78, -0.58],
      [0.78, -0.58],
    ]) {
      const tower = new THREE.Mesh(assets.stoneTowerGeo, assets.ezDarkStoneMat);
      tower.position.set(tx, 1.12, tz);
      tower.castShadow = true;
      group.add(tower);
    }

    // Courtyard glowing brazier (as seen in reference screenshots #1 and #3)
    const brazier = new THREE.Mesh(assets.brazierGeo, assets.brazierMat);
    brazier.position.set(0, 1.32, 0.15);
    group.add(brazier);

    const fire = new THREE.Mesh(assets.fireConeGeo, assets.fireMat);
    fire.position.set(0, 1.62, 0.15);
    group.add(fire);
    flames.push(fire);

    // Tall Ezomyte indigo-blue banners on front bastion
    for (const bx of [-0.52, 0.52]) {
      const banner = new THREE.Mesh(assets.bannerGeo, assets.ezBannerMat);
      banner.position.set(bx, 0.95, 0.85);
      group.add(banner);
    }
  } else if (castle.faction === "Maraketh") {
    // Rose-sandstone domed desert citadel with twin domed turrets & amber banners (screenshot #1 right)
    const plinth = new THREE.Mesh(assets.plinthGeo, assets.maSandstoneMat);
    plinth.position.y = 0.25;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const wall = new THREE.Mesh(assets.stoneWallGeo, assets.maSandstoneMat);
    wall.position.set(0, 0.92, 0);
    wall.castShadow = true;
    group.add(wall);

    const mainDome = new THREE.Mesh(assets.domeGeo, assets.maDomeMat);
    mainDome.position.set(0, 1.45, -0.15);
    mainDome.castShadow = true;
    group.add(mainDome);

    for (const [dx, dz] of [
      [-0.74, 0.48],
      [0.74, 0.48],
      [-0.65, -0.55],
      [0.65, -0.55],
    ]) {
      const turret = new THREE.Mesh(assets.stoneTowerGeo, assets.maSandstoneMat);
      turret.position.set(dx, 1.05, dz);
      group.add(turret);
      const cap = new THREE.Mesh(assets.smallDomeGeo, assets.maDomeMat);
      cap.position.set(dx, 1.72, dz);
      group.add(cap);
    }

    const fire = new THREE.Mesh(assets.fireConeGeo, assets.fireMat);
    fire.position.set(0, 1.0, 0.82);
    group.add(fire);
    flames.push(fire);

    for (const bx of [-0.45, 0.45]) {
      const banner = new THREE.Mesh(assets.bannerGeo, assets.maBannerMat);
      banner.position.set(bx, 0.96, 0.82);
      group.add(banner);
    }
  } else {
    // Karui tiered timber-and-stone island stronghold with steep pitched roofs & corner braziers (screenshot #2)
    const plinth = new THREE.Mesh(assets.plinthGeo, assets.kaRockMat);
    plinth.position.y = 0.3;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const baseHall = new THREE.Mesh(assets.timberBaseGeo, assets.kaTimberMat);
    baseHall.position.set(0, 0.98, 0.05);
    baseHall.castShadow = true;
    group.add(baseHall);

    const lowerRoof = new THREE.Mesh(assets.timberRoofGeo, assets.kaRoofMat);
    lowerRoof.position.set(0, 1.7, 0.05);
    lowerRoof.rotation.y = Math.PI / 4;
    lowerRoof.castShadow = true;
    group.add(lowerRoof);

    const upperHall = new THREE.Mesh(assets.timberBaseGeo, assets.kaTimberMat);
    upperHall.scale.set(0.68, 0.78, 0.72);
    upperHall.position.set(0, 1.68, -0.25);
    upperHall.castShadow = true;
    group.add(upperHall);

    const upperRoof = new THREE.Mesh(assets.timberRoofGeo, assets.kaRoofMat);
    upperRoof.scale.set(0.72, 0.85, 0.72);
    upperRoof.position.set(0, 2.28, -0.25);
    upperRoof.rotation.y = Math.PI / 4;
    upperRoof.castShadow = true;
    group.add(upperRoof);

    // Corner glowing orange braziers
    for (const bx of [-0.62, 0.62]) {
      const fire = new THREE.Mesh(assets.fireConeGeo, assets.fireMat);
      fire.scale.setScalar(0.75);
      fire.position.set(bx, 1.15, 0.74);
      group.add(fire);
      flames.push(fire);
    }

    for (const bx of [-0.46, 0.46]) {
      const banner = new THREE.Mesh(assets.bannerGeo, assets.kaBannerMat);
      banner.position.set(bx, 0.95, 0.72);
      group.add(banner);
    }
  }

  // Glowing gate rune circle on the ground in front of the fortress (iconic PoE2 Atlas look)
  const runeMat = new THREE.MeshBasicMaterial({
    color: runeColor,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });
  const runeRing = new THREE.Mesh(assets.runeDiscGeo, runeMat);
  runeRing.rotation.x = -Math.PI / 2;
  runeRing.position.set(0, 0.18, 1.82);
  group.add(runeRing);

  const runeCore = new THREE.Mesh(assets.runeCoreGeo, runeMat);
  runeCore.rotation.x = -Math.PI / 2;
  runeCore.position.set(0, 0.17, 1.82);
  group.add(runeCore);

  // Blood Moon or Under Attack pulsing ground ring
  let flagRing: THREE.Mesh | null = null;
  if (castle.flags.bloodMoon || castle.flags.underAttack) {
    flagRing = new THREE.Mesh(
      assets.siegeRingGeo,
      castle.flags.bloodMoon ? assets.bloodMoonMat : assets.siegeFireMat
    );
    flagRing.rotation.x = -Math.PI / 2;
    flagRing.position.set(0, 0.24, 0);
    group.add(flagRing);
  }

  // Invisible hit sphere for crisp raycasting clicks & hover
  const hitMesh = new THREE.Mesh(assets.hitSphereGeo, assets.invisibleHitMat);
  hitMesh.position.y = 1.15;
  hitMesh.userData = { castleIndex: castle.index };
  group.add(hitMesh);

  return { group, hitMesh, runeMat, flames, flagRing };
}

export function WarMap3DCanvas({
  castles,
  selectedCastleIndex,
  onSelectCastle,
  layerMode,
  factionFilter,
  frontlineOnly,
  flagsOnly,
  searchQuery,
  heatmap = {},
  heightClass = "h-[580px]",
}: WarMap3DCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hoverState, setHoverState] = useState<HoverState | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExpandedFallback, setIsExpandedFallback] = useState(false);

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const flyTargetRef = useRef<{ target: THREE.Vector3; camPos: THREE.Vector3 } | null>(null);
  const selectionRingRef = useRef<THREE.Mesh | null>(null);
  const castleVisualsRef = useRef<
    Map<
      number,
      {
        group: THREE.Group;
        runeMat: THREE.MeshBasicMaterial;
        pos: THREE.Vector3;
      }
    >
  >(new Map());
  const onSelectRef = useRef(onSelectCastle);
  onSelectRef.current = onSelectCastle;

  const field = useMemo(() => createBiomeField(castles), [castles]);
  const placedCastles = useMemo(() => computeCastleWorldPositions(castles, field), [castles, field]);
  const edges = useMemo(() => buildUniqueEdges(castles), [castles]);
  const frontline = useMemo(() => getFrontlineIndices(castles), [castles]);
  const chokepointSet = useMemo(() => {
    return new Set(
      computeChokepoints(castles)
        .filter((cp) => cp.isArticulation)
        .map((cp) => cp.castle.index)
    );
  }, [castles]);
  const scenery = useMemo(() => generateSceneryProps(placedCastles, field), [placedCastles, field]);
  const maxCommanders = useMemo(() => Math.max(1, ...castles.map((c) => c.commanders)), [castles]);
  const maxHeat = useMemo(() => Math.max(1, ...Object.values(heatmap)), [heatmap]);

  // Build & manage Three.js scene when castles / topology change
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      setWebglError("WebGL is unavailable in this browser. Switch back to the 2D Map view.");
      return;
    }

    setWebglError(null);
    const width = container.clientWidth || 960;
    const height = container.clientHeight || 580;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a0d);
    scene.fog = new THREE.FogExp2(0x070a0d, 0.0054);

    // Classic PoE2 angled isometric perspective camera
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.5, 420);
    camera.position.set(0, 66, 68);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.39;
    controls.minPolarAngle = Math.PI * 0.14;
    controls.minDistance = 18;
    controls.maxDistance = 138;
    controls.screenSpacePanning = false;
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    controls.target.set(0, 0, 4);
    controls.update();
    controlsRef.current = controls;

    // Dramatic grimdark PoE2 lighting
    const hemi = new THREE.HemisphereLight(0x88a2bd, 0x1a1512, 0.72);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe1b5, 1.55);
    sun.position.set(45, 78, 38);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -78;
    sun.shadow.camera.right = 78;
    sun.shadow.camera.top = 78;
    sun.shadow.camera.bottom = -78;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 190;
    scene.add(sun);

    const coolRim = new THREE.DirectionalLight(0x5280b8, 0.45);
    coolRim.position.set(-55, 40, -50);
    scene.add(coolRim);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];

    // 1. Sculpted Biome Terrain Mesh
    const segments = 144;
    const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segments, segments);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const sample = sampleTerrainPoint(x, z, field);
      posAttr.setY(i, sample.height);
      colors[i * 3] = sample.color[0];
      colors[i * 3 + 1] = sample.color[1];
      colors[i * 3 + 2] = sample.color[2];
    }
    terrainGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.04,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);
    disposableGeos.push(terrainGeo);
    disposableMats.push(terrainMat);

    // 2. Deep Teal Coastal Water Plane (matches screenshot #2 island coves)
    const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0d363e,
      roughness: 0.22,
      metalness: 0.32,
      transparent: true,
      opacity: 0.86,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = WATER_LEVEL;
    scene.add(waterMesh);
    disposableGeos.push(waterGeo);
    disposableMats.push(waterMat);

    // 3. Instanced Pine Forests, Snow-Capped Mountains & Coastal Rocks
    const dummy = new THREE.Object3D();

    if (scenery.trees.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.75, 5);
      const lowerFoliageGeo = new THREE.ConeGeometry(0.68, 1.75, 6);
      const upperFoliageGeo = new THREE.ConeGeometry(0.46, 1.35, 6);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2b1d12, roughness: 0.95 });
      const foliageMat = new THREE.MeshStandardMaterial({
        color: 0x1d311a,
        roughness: 0.9,
        flatShading: true,
      });

      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, scenery.trees.length);
      const lowInst = new THREE.InstancedMesh(lowerFoliageGeo, foliageMat, scenery.trees.length);
      const upInst = new THREE.InstancedMesh(upperFoliageGeo, foliageMat, scenery.trees.length);

      scenery.trees.forEach((t, idx) => {
        dummy.position.set(t.x, t.y + 0.35 * t.scale, t.z);
        dummy.rotation.set(0, t.rotationY, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 1.15 * t.scale, t.z);
        dummy.updateMatrix();
        lowInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(t.x, t.y + 1.95 * t.scale, t.z);
        dummy.updateMatrix();
        upInst.setMatrixAt(idx, dummy.matrix);
      });

      lowInst.castShadow = true;
      scene.add(trunkInst, lowInst, upInst);
      disposableGeos.push(trunkGeo, lowerFoliageGeo, upperFoliageGeo);
      disposableMats.push(trunkMat, foliageMat);
    }

    if (scenery.mountains.length > 0) {
      const peakGeo = new THREE.ConeGeometry(2.5, 5.2, 6);
      const snowGeo = new THREE.ConeGeometry(1.02, 1.85, 6);
      const peakMat = new THREE.MeshStandardMaterial({
        color: 0x3b4048,
        roughness: 0.92,
        flatShading: true,
      });
      const snowMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5df,
        roughness: 0.78,
        flatShading: true,
      });

      const peakInst = new THREE.InstancedMesh(peakGeo, peakMat, scenery.mountains.length);
      const snowInst = new THREE.InstancedMesh(snowGeo, snowMat, scenery.mountains.length);

      scenery.mountains.forEach((m, idx) => {
        dummy.position.set(m.x, m.y + 1.9 * m.scale, m.z);
        dummy.rotation.set(0, m.rotationY, 0);
        dummy.scale.set(m.scale, m.scale * 1.12, m.scale);
        dummy.updateMatrix();
        peakInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(m.x, m.y + 3.85 * m.scale, m.z);
        dummy.scale.set(m.scale, m.scale * 1.12, m.scale);
        dummy.updateMatrix();
        snowInst.setMatrixAt(idx, dummy.matrix);
      });

      peakInst.castShadow = true;
      peakInst.receiveShadow = true;
      scene.add(peakInst, snowInst);
      disposableGeos.push(peakGeo, snowGeo);
      disposableMats.push(peakMat, snowMat);
    }

    if (scenery.rocks.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(0.65, 0);
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x45494f,
        roughness: 0.95,
        flatShading: true,
      });
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, scenery.rocks.length);
      scenery.rocks.forEach((r, idx) => {
        dummy.position.set(r.x, r.y + 0.25 * r.scale, r.z);
        dummy.rotation.set(r.tint, r.rotationY, r.tint * 0.5);
        dummy.scale.set(r.scale * 1.3, r.scale * 0.85, r.scale);
        dummy.updateMatrix();
        rockInst.setMatrixAt(idx, dummy.matrix);
      });
      scene.add(rockInst);
      disposableGeos.push(rockGeo);
      disposableMats.push(rockMat);
    }

    // 4. Golden Dashed Terrain-Following Atlas Supply Routes
    const placedByIndex = new Map(placedCastles.map((p) => [p.castle.index, p]));
    const normalLineMat = new THREE.LineDashedMaterial({
      color: 0xc89b3c,
      dashSize: 0.85,
      gapSize: 0.65,
      transparent: true,
      opacity: 0.62,
    });
    const contestedLineMat = new THREE.LineDashedMaterial({
      color: 0xffc857,
      dashSize: 1.0,
      gapSize: 0.55,
      transparent: true,
      opacity: 0.92,
    });
    disposableMats.push(normalLineMat, contestedLineMat);

    for (const edge of edges) {
      const a = placedByIndex.get(edge.from);
      const b = placedByIndex.get(edge.to);
      if (!a || !b) continue;
      const curvePts = buildPathCurvePoints(a, b, field, 16).map(
        (pt) => new THREE.Vector3(pt.x, pt.y, pt.z)
      );
      const lineGeo = new THREE.BufferGeometry().setFromPoints(curvePts);
      const line = new THREE.Line(lineGeo, edge.contested ? contestedLineMat : normalLineMat);
      line.computeLineDistances();
      scene.add(line);
      disposableGeos.push(lineGeo);
    }

    // 5. Faction 3D Fortresses
    const castleAssets = createSharedCastleAssets();
    const hitMeshes: THREE.Mesh[] = [];
    const animatedFlames: Array<{ mesh: THREE.Mesh; phase: number; baseY: number }> = [];
    const animatedRings: Array<{ mesh: THREE.Mesh; phase: number }> = [];
    const visualsMap = new Map<
      number,
      { group: THREE.Group; runeMat: THREE.MeshBasicMaterial; pos: THREE.Vector3 }
    >();

    for (const placed of placedCastles) {
      const runeColor = layerHexColor(placed.castle, "factions", maxCommanders, heatmap, maxHeat);
      const built = buildFactionFortressGroup(
        placed.castle,
        castleAssets,
        runeColor,
        chokepointSet.has(placed.castle.index)
      );
      built.group.position.set(placed.x, placed.y - 0.12, placed.z);
      // Slight deterministic facing variation so strongholds feel handcrafted
      built.group.rotation.y = ((placed.castle.index * 53) % 360) * (Math.PI / 180) * 0.18;
      scene.add(built.group);

      hitMeshes.push(built.hitMesh);
      disposableMats.push(built.runeMat);
      for (const f of built.flames) {
        animatedFlames.push({ mesh: f, phase: placed.castle.index * 1.7, baseY: f.position.y });
      }
      if (built.flagRing) {
        animatedRings.push({ mesh: built.flagRing, phase: placed.castle.index * 0.9 });
      }
      visualsMap.set(placed.castle.index, {
        group: built.group,
        runeMat: built.runeMat,
        pos: new THREE.Vector3(placed.x, placed.y, placed.z),
      });
    }
    castleVisualsRef.current = visualsMap;

    // 6. Selected Castle Golden Beacon Ring
    const selRingGeo = new THREE.RingGeometry(2.25, 2.7, 32);
    const selRingMat = new THREE.MeshBasicMaterial({
      color: 0xf8e0a1,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });
    const selRing = new THREE.Mesh(selRingGeo, selRingMat);
    selRing.rotation.x = -Math.PI / 2;
    selRing.visible = false;
    scene.add(selRing);
    selectionRingRef.current = selRing;
    disposableGeos.push(selRingGeo);
    disposableMats.push(selRingMat);

    // Raycasting for hover & click (distinguish click from drag)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const pickCastle = (clientX: number, clientY: number): Castle | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length === 0) return null;
      const idx = hits[0].object.userData.castleIndex as number;
      return placedByIndex.get(idx)?.castle ?? null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      flyTargetRef.current = null; // User manual drag cancels smooth fly-to
    };

    const handlePointerMove = (e: PointerEvent) => {
      const castle = pickCastle(e.clientX, e.clientY);
      const rect = renderer.domElement.getBoundingClientRect();
      if (castle) {
        renderer.domElement.style.cursor = "pointer";
        setHoverState({
          castle,
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
      } else {
        renderer.domElement.style.cursor = "grab";
        setHoverState(null);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const castle = pickCastle(e.clientX, e.clientY);
      if (castle) {
        onSelectRef.current(castle.index);
      }
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      flyTargetRef.current = null;
    };

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointermove", handlePointerMove);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);
    renderer.domElement.addEventListener("wheel", handleWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 580;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      // Flicker castle fire braziers
      for (const f of animatedFlames) {
        const flicker = 0.86 + Math.sin(elapsed * 9.5 + f.phase) * 0.16 + Math.cos(elapsed * 14 + f.phase) * 0.08;
        f.mesh.scale.y = flicker;
        f.mesh.position.y = f.baseY + (flicker - 1) * 0.15;
      }

      // Pulse Blood Moon / Under Attack rings
      for (const r of animatedRings) {
        const pulse = 1 + Math.sin(elapsed * 3.4 + r.phase) * 0.16;
        r.mesh.scale.setScalar(pulse);
      }

      if (selRing.visible) {
        selRing.rotation.z = elapsed * 0.5;
      }

      // Smooth fly-to camera when focusing a castle
      if (flyTargetRef.current) {
        controls.target.lerp(flyTargetRef.current.target, 0.08);
        camera.position.lerp(flyTargetRef.current.camPos, 0.08);
        if (controls.target.distanceTo(flyTargetRef.current.target) < 0.25) {
          flyTargetRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      renderer.domElement.removeEventListener("wheel", handleWheel);
      controls.dispose();
      for (const g of [...disposableGeos, ...castleAssets.geometries]) g.dispose();
      for (const m of [...disposableMats, ...castleAssets.materials]) m.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      castleVisualsRef.current.clear();
    };
  }, [placedCastles, edges, field, scenery, chokepointSet, maxCommanders, heatmap, maxHeat]);

  // Update visual filtering, layer rune colors, and selection beacon without rebuilding the WebGL world
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    for (const placed of placedCastles) {
      const vis = castleVisualsRef.current.get(placed.castle.index);
      if (!vis) continue;
      const c = placed.castle;

      let matched = true;
      if (factionFilter !== "ALL" && c.faction !== factionFilter) matched = false;
      if (frontlineOnly && !frontline.has(c.index)) matched = false;
      if (flagsOnly && !c.flags.bloodMoon && !c.flags.underAttack) matched = false;
      if (q) {
        const hay = `#${c.index} ${c.index} ${c.account} ${c.faction} ${c.blockX},${c.blockY} (${c.blockX}, ${c.blockY})`.toLowerCase();
        if (!hay.includes(q)) matched = false;
      }

      const isSelected = c.index === selectedCastleIndex;
      vis.group.visible = matched || isSelected;
      vis.runeMat.color.setHex(layerHexColor(c, layerMode, maxCommanders, heatmap, maxHeat));
    }

    const selRing = selectionRingRef.current;
    if (selRing) {
      if (selectedCastleIndex !== null) {
        const target = castleVisualsRef.current.get(selectedCastleIndex);
        if (target) {
          selRing.position.set(target.pos.x, target.pos.y + 0.16, target.pos.z);
          selRing.visible = true;
          flyTargetRef.current = {
            target: target.pos.clone(),
            camPos: new THREE.Vector3(target.pos.x, target.pos.y + 30, target.pos.z + 30),
          };
        } else {
          selRing.visible = false;
        }
      } else {
        selRing.visible = false;
      }
    }
  }, [
    placedCastles,
    selectedCastleIndex,
    layerMode,
    factionFilter,
    frontlineOnly,
    flagsOnly,
    searchQuery,
    frontline,
    maxCommanders,
    heatmap,
    maxHeat,
  ]);

  const zoomStep = (factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    flyTargetRef.current = null;
    const offset = cam.position.clone().sub(ctrl.target);
    const nextLen = Math.max(18, Math.min(138, offset.length() * factor));
    offset.setLength(nextLen);
    cam.position.copy(ctrl.target).add(offset);
  };

  const resetCamera = () => {
    flyTargetRef.current = {
      target: new THREE.Vector3(0, 0, 4),
      camPos: new THREE.Vector3(0, 66, 68),
    };
  };

  useEffect(() => {
    const onFsChange = () => {
      const active = document.fullscreenElement === wrapperRef.current;
      setIsFullscreen(active);
      if (!active) setIsExpandedFallback(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isExpandedFallback) {
        setIsExpandedFallback(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isExpandedFallback]);

  const activeFullscreen = isFullscreen || isExpandedFallback;

  const toggleFullscreen = async () => {
    if (document.fullscreenElement === wrapperRef.current) {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
      setIsExpandedFallback(false);
      return;
    }
    if (isExpandedFallback) {
      setIsExpandedFallback(false);
      return;
    }
    const el = wrapperRef.current;
    if (el && typeof el.requestFullscreen === "function") {
      try {
        await el.requestFullscreen();
        return;
      } catch {
        // Fallback to full-viewport overlay if Fullscreen API is blocked
      }
    }
    setIsExpandedFallback(true);
  };

  const selectedCastle = useMemo(
    () => (selectedCastleIndex !== null ? castles.find((c) => c.index === selectedCastleIndex) ?? null : null),
    [castles, selectedCastleIndex]
  );

  if (webglError) {
    return (
      <div
        className={`poe-panel flex w-full flex-col items-center justify-center rounded-xl p-8 text-center ${heightClass}`}
      >
        <Compass className="h-10 w-10 text-[#c89b3c]" />
        <h3 className="font-display mt-3 text-base font-semibold text-[#f2e7d0]">
          3D Atlas Unavailable
        </h3>
        <p className="mt-1 max-w-md text-xs text-[#9aa0ae]">{webglError}</p>
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      className={`poe-panel select-none overflow-hidden ${
        activeFullscreen
          ? "fixed inset-0 z-50 h-screen w-screen rounded-none border-0 bg-[#070a0d]"
          : `relative w-full rounded-xl ${heightClass}`
      }`}
    >
      <div ref={mountRef} className="h-full w-full touch-none" />

      {/* Selected Castle Compact Pill in Fullscreen Mode */}
      {activeFullscreen && selectedCastle && (
        <div className="pointer-events-none absolute left-4 top-4 z-10 flex items-center gap-3 rounded-lg border border-[#c89b3c]/50 bg-[#0b0d12]/90 px-3.5 py-2 text-xs shadow-xl backdrop-blur-md">
          <img
            src={FACTION_THEME[selectedCastle.faction].crestSrc}
            alt={selectedCastle.faction}
            className="h-8 w-8 rounded border border-[#c89b3c]/40 object-cover"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display font-bold text-[#f3dfb8]">
                CASTLE #{selectedCastle.index}
              </span>
              <span className={`font-semibold ${FACTION_THEME[selectedCastle.faction].textClass}`}>
                {selectedCastle.faction}
              </span>
            </div>
            <div className="font-mono-tech text-[11px] text-[#b4bac6]">
              {selectedCastle.account} • {Math.round(selectedCastle.relativeStrength * 100)}% str •{" "}
              {selectedCastle.commanders} cmd
            </div>
          </div>
        </div>
      )}

      {/* Camera & Fullscreen Controls */}
      <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
            activeFullscreen
              ? "border-[#e6be6a] bg-[#c89b3c] text-[#0a0b0e] shadow-lg"
              : "border-[#c89b3c]/45 bg-[#10131b]/90 text-[#e6be6a] hover:border-[#e6be6a]"
          }`}
          aria-label={activeFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          title={activeFullscreen ? "Exit fullscreen (Esc)" : "Fullscreen 3D Atlas"}
        >
          {activeFullscreen ? (
            <Minimize2 className="h-4 w-4" />
          ) : (
            <Maximize2 className="h-4 w-4" />
          )}
        </button>
        <button
          type="button"
          onClick={() => zoomStep(0.78)}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#c89b3c]/35 bg-[#10131b]/90 text-[#e6be6a] hover:border-[#e6be6a]"
          aria-label="Zoom in 3D"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomStep(1.28)}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#c89b3c]/35 bg-[#10131b]/90 text-[#e6be6a] hover:border-[#e6be6a]"
          aria-label="Zoom out 3D"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#c89b3c]/35 bg-[#10131b]/90 text-[#e6be6a] hover:border-[#e6be6a]"
          aria-label="Reset 3D camera"
          title="Reset isometric camera"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Controls Hint & Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-[#c89b3c]/30 bg-[#0b0d12]/90 px-3 py-1.5 text-[11px] text-[#c7bfae] backdrop-blur-sm">
        <span className="inline-flex items-center gap-1.5">
          <Compass className="h-3 w-3 text-[#c89b3c]" />
          Left-Drag: Pan • Right-Drag: Rotate • Wheel: Zoom{activeFullscreen ? " • Esc: Exit Fullscreen" : ""}
        </span>
        <span className="hidden items-center gap-1.5 border-l border-white/10 pl-3 sm:inline-flex">
          <span className="h-2.5 w-2.5 rounded-full bg-[#4ea8de]" /> Ezomyte Bastion
        </span>
        <span className="hidden items-center gap-1.5 sm:inline-flex">
          <span className="h-2.5 w-2.5 rounded-full bg-[#e09f3e]" /> Maraketh Citadel
        </span>
        <span className="hidden items-center gap-1.5 sm:inline-flex">
          <span className="h-2.5 w-2.5 rounded-full bg-[#d64545]" /> Karui Stronghold
        </span>
      </div>

      {/* PoE2 In-Game Styled Floating Hover Card (inspired by Valako Manor tooltip) */}
      {hoverState && (
        <div
          className="pointer-events-none absolute z-20 w-64 overflow-hidden rounded-lg border border-[#c89b3c]/65 bg-[#0c0a09]/95 shadow-2xl backdrop-blur-md"
          style={{
            left: Math.min(
              hoverState.x + 18,
              Math.max(16, (wrapperRef.current?.clientWidth ?? 900) - 276)
            ),
            top: Math.max(12, hoverState.y - 18),
          }}
        >
          <div className="border-b border-[#c89b3c]/35 bg-gradient-to-r from-[#261a12] via-[#1c1410] to-[#261a12] px-3 py-2 text-center">
            <div className="font-display text-sm font-bold tracking-wider text-[#f3dfb8]">
              CASTLE #{hoverState.castle.index}
            </div>
            <div className="text-[11px] font-semibold tracking-wide">
              <span className="text-[#9aa0ae]">FACTION: </span>
              <span className={FACTION_THEME[hoverState.castle.faction].textClass}>
                {hoverState.castle.faction.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 px-3 py-2.5 text-center text-xs">
            <div className="truncate text-[#d9d0c0]">
              <span className="text-[#8f96a6]">Owned By: </span>
              <span className="font-mono-tech font-semibold text-[#f2e7d0]">
                {hoverState.castle.account}
              </span>
            </div>
            <div className="font-mono-tech text-[11px] text-[#c89b3c]">
              Stationed Commanders: {hoverState.castle.commanders}
            </div>
            <div className="flex items-center justify-center gap-3 font-mono-tech text-[11px] text-[#b4bac6]">
              <span>Strength {Math.round(hoverState.castle.relativeStrength * 100)}%</span>
              <span>
                Block ({hoverState.castle.blockX}, {hoverState.castle.blockY})
              </span>
            </div>
            {(hoverState.castle.flags.bloodMoon || hoverState.castle.flags.underAttack) && (
              <div className="flex items-center justify-center gap-2 pt-1">
                {hoverState.castle.flags.bloodMoon && (
                  <span className="inline-flex items-center gap-1 rounded bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-200">
                    <Moon className="h-3 w-3" /> Blood Moon
                  </span>
                )}
                {hoverState.castle.flags.underAttack && (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                    <Flame className="h-3 w-3" /> Under Attack
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
