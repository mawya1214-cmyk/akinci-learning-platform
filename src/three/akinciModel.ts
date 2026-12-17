import * as THREE from 'three';
import { AircraftPartId } from '../types/curriculum';

export interface AkinciModelBundle {
  root: THREE.Group;
  partGroups: Record<AircraftPartId, THREE.Group>;
  clickableMeshes: THREE.Mesh[];
  propellers: THREE.Group[];
  controlSurfaces: {
    leftAileron: THREE.Object3D;
    rightAileron: THREE.Object3D;
    leftElevator: THREE.Object3D;
    rightElevator: THREE.Object3D;
    rudder: THREE.Object3D;
    leftFlap: THREE.Object3D;
    rightFlap: THREE.Object3D;
  };
  airflowGroup: THREE.Group;
  airflowParticles: THREE.InstancedMesh;
  airflowCurves: THREE.CatmullRomCurve3[];
  forceArrows: {
    lift: THREE.Group;
    weight: THREE.Group;
    thrust: THREE.Group;
    drag: THREE.Group;
  };
  propulsionGroup: THREE.Group;
  propulsionParticles: THREE.InstancedMesh;
  applyFlightSimControls: (params: {
    delta: number;
    leftRpmPct: number;
    rightRpmPct: number;
    rollCmd: number;
    pitchCmd: number;
    yawCmd: number;
    flapsDeg: 0 | 15 | 30;
    gearDeployed: boolean;
  }) => void;
  updateAnimation: (params: {
    elapsed: number;
    delta: number;
    isPlaying: boolean;
    explodeAmount: number;
    selectedPart: AircraftPartId | null;
    hoveredPart: AircraftPartId | null;
    mode: 'explore' | 'airflow' | 'propulsion';
    angleOfAttackDeg: number;
    throttlePct: number;
  }) => void;
  dispose: () => void;
}

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

function createCompositeSurfaceTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#CFD7E3';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle composite weave & panel seams
  ctx.strokeStyle = 'rgba(20, 32, 48, 0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Fine rivets along seams
  ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
  for (let x = 16; x < 512; x += 64) {
    for (let y = 16; y < 512; y += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function createAirfoilShape(chord: number, thickness: number): THREE.Shape {
  const s = new THREE.Shape();
  // Cambered educational airfoil aligned in XY where X = chord (-chord/2 to +chord/2), Y = thickness
  s.moveTo(chord * 0.5, 0);
  s.bezierCurveTo(chord * 0.25, thickness * 1.15, -chord * 0.2, thickness * 0.95, -chord * 0.5, 0.01);
  s.bezierCurveTo(-chord * 0.2, -thickness * 0.25, chord * 0.25, -thickness * 0.32, chord * 0.5, 0);
  return s;
}

function createForceArrow(colorHex: number): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.2,
  });
  const shaftGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.0, 12);
  shaftGeo.translate(0, 0.5, 0);
  const headGeo = new THREE.ConeGeometry(0.125, 0.32, 16);
  headGeo.translate(0, 1.14, 0);

  const shaft = new THREE.Mesh(shaftGeo, mat);
  const head = new THREE.Mesh(headGeo, mat);
  group.add(shaft, head);
  return group;
}

export function buildAkinciEducationalModel(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): AkinciModelBundle {
  const root = new THREE.Group();
  const bodyTex = createCompositeSurfaceTexture(renderer);

  const materialsToDispose: THREE.Material[] = [];
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const texturesToDispose: THREE.Texture[] = [bodyTex];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materialsToDispose.push(m);
    return m;
  };

  // Distinct PBR materials per subsystem for realistic contrast & individual highlighting
  const makePartMat = (
    color: number,
    roughness: number,
    metalness: number,
    useMap = false
  ): THREE.MeshStandardMaterial =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        map: useMap ? bodyTex : null,
      })
    );

  const matFuselage = makePartMat(0xd4dce6, 0.42, 0.18, true);
  const matWings = makePartMat(0xc4cfdc, 0.38, 0.2, true);
  const matNacelle = makePartMat(0x2d3a4b, 0.32, 0.65);
  const matPropBlade = makePartMat(0x161d28, 0.45, 0.35);
  const matSpinner = makePartMat(0xe2e8f0, 0.18, 0.88);
  const matTail = makePartMat(0xbcc8d8, 0.4, 0.22, true);
  const matSatcom = makePartMat(0xeef2f6, 0.28, 0.08);
  const matSensorBody = makePartMat(0x1e293b, 0.35, 0.72);
  const matSensorGlass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f2b3c,
      metalness: 0.1,
      roughness: 0.08,
      clearcoat: 1.0,
      ior: 1.54,
      transmission: isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: isSoftwareGl ? 0.55 : 1.0,
    })
  );
  const matSurface = makePartMat(0x008b3d, 0.45, 0.18); // Sudan green educational control surface highlight
  const matGearStrut = makePartMat(0x94a3b8, 0.22, 0.85);
  const matGearTire = makePartMat(0x111827, 0.88, 0.05);
  const matStripeRed = makePartMat(0xd21034, 0.42, 0.15);

  const partGroups: Record<AircraftPartId, THREE.Group> = {
    fuselage: new THREE.Group(),
    wings: new THREE.Group(),
    engines: new THREE.Group(),
    tail: new THREE.Group(),
    satcom: new THREE.Group(),
    sensors: new THREE.Group(),
    surfaces: new THREE.Group(),
    gear: new THREE.Group(),
  };

  const partBasePositions: Record<AircraftPartId, THREE.Vector3> = {
    fuselage: new THREE.Vector3(0, 0, 0),
    wings: new THREE.Vector3(0, 0, 0),
    engines: new THREE.Vector3(0, 0, 0),
    tail: new THREE.Vector3(0, 0, 0),
    satcom: new THREE.Vector3(0, 0, 0),
    sensors: new THREE.Vector3(0, 0, 0),
    surfaces: new THREE.Vector3(0, 0, 0),
    gear: new THREE.Vector3(0, 0, 0),
  };

  const partExplodeDirs: Record<AircraftPartId, THREE.Vector3> = {
    fuselage: new THREE.Vector3(0, 0, 0),
    wings: new THREE.Vector3(0, 1.0, 0),
    engines: new THREE.Vector3(0, 0.15, 1.15),
    tail: new THREE.Vector3(0, 0.45, -1.2),
    satcom: new THREE.Vector3(0, 1.15, 0.1),
    sensors: new THREE.Vector3(0, -0.95, 0.25),
    surfaces: new THREE.Vector3(0, 0.6, -0.35),
    gear: new THREE.Vector3(0, -1.0, 0),
  };

  const clickableMeshes: THREE.Mesh[] = [];
  const registerPartMesh = (partId: AircraftPartId, mesh: THREE.Mesh) => {
    mesh.userData.partId = partId;
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    clickableMeshes.push(mesh);
    partGroups[partId].add(mesh);
  };

  // 1. FUSELAGE (Slender sculpted composite body + pointed radar nose)
  const fuselageLathePoints = [
    new THREE.Vector2(0.0, 3.35), // Sharp nose tip (+Z)
    new THREE.Vector2(0.09, 3.15),
    new THREE.Vector2(0.22, 2.75),
    new THREE.Vector2(0.32, 2.15),
    new THREE.Vector2(0.36, 1.35),
    new THREE.Vector2(0.35, 0.4),
    new THREE.Vector2(0.30, -0.7),
    new THREE.Vector2(0.22, -1.8),
    new THREE.Vector2(0.14, -2.75),
    new THREE.Vector2(0.05, -3.25), // Tail cone (-Z)
    new THREE.Vector2(0.0, -3.32),
  ];
  // Rotate Lathe points so Y becomes Z
  const latheVecs = fuselageLathePoints.map((p) => new THREE.Vector2(p.x, p.y)).reverse();
  const fuselageGeo = trackGeo(new THREE.LatheGeometry(latheVecs, 28));
  fuselageGeo.rotateX(Math.PI / 2);
  fuselageGeo.scale(0.95, 0.88, 1);
  const fuselageMesh = new THREE.Mesh(fuselageGeo, matFuselage);
  fuselageMesh.position.set(0, 0.18, 0);
  registerPartMesh('fuselage', fuselageMesh);

  // Subtle Sudan crimson research accent collar near nose
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.245, 0.275, 0.14, 24));
  collarGeo.rotateX(Math.PI / 2);
  collarGeo.scale(0.95, 0.88, 1);
  const collarMesh = new THREE.Mesh(collarGeo, matStripeRed);
  collarMesh.position.set(0, 0.18, 2.45);
  registerPartMesh('fuselage', collarMesh);

  // 2. HIGH-ASPECT GULL WINGS + WINGLETS
  const wingSectionShape = createAirfoilShape(1.15, 0.14);
  const innerSpan = 2.05;
  const outerSpan = 3.15;

  const buildWingHalf = (side: -1 | 1) => {
    // Inner wing section (nearly horizontal with subtle dihedral)
    const innerGeo = trackGeo(
      new THREE.ExtrudeGeometry(wingSectionShape, {
        depth: innerSpan,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.015,
        bevelSegments: 2,
      })
    );
    innerGeo.rotateY(side === 1 ? Math.PI / 2 : -Math.PI / 2);
    const innerWing = new THREE.Mesh(innerGeo, matWings);
    innerWing.position.set(side * 0.25, 0.25, 0.15);
    innerWing.rotation.z = side * 0.03;
    innerWing.rotation.y = side * -0.05;
    registerPartMesh('wings', innerWing);

    // Outer swept & tapered wing panel (gull dihedral transition)
    const outerShape = createAirfoilShape(0.84, 0.105);
    const outerGeo = trackGeo(
      new THREE.ExtrudeGeometry(outerShape, {
        depth: outerSpan,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.014,
        bevelSegments: 2,
      })
    );
    outerGeo.rotateY(side === 1 ? Math.PI / 2 : -Math.PI / 2);
    const outerWing = new THREE.Mesh(outerGeo, matWings);
    outerWing.position.set(side * 2.25, 0.31, 0.04);
    outerWing.rotation.z = side * 0.075;
    outerWing.rotation.y = side * -0.14;
    registerPartMesh('wings', outerWing);

    // Upturned Winglet
    const wingletShape = new THREE.Shape();
    wingletShape.moveTo(0, 0);
    wingletShape.lineTo(0.42, 0);
    wingletShape.lineTo(0.18, 0.56);
    wingletShape.lineTo(-0.04, 0.52);
    wingletShape.closePath();

    const wingletGeo = trackGeo(
      new THREE.ExtrudeGeometry(wingletShape, {
        depth: 0.04,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.01,
        bevelSegments: 2,
      })
    );
    wingletGeo.rotateY(-Math.PI / 2);
    const winglet = new THREE.Mesh(wingletGeo, matWings);
    winglet.position.set(side * 5.34, 0.54, -0.55);
    winglet.rotation.z = side * -0.28;
    registerPartMesh('wings', winglet);
  };
  buildWingHalf(1);
  buildWingHalf(-1);

  // 3. TWIN TURBOPROP ENGINE NACELLES & 5-BLADE PROPELLERS
  const propellers: THREE.Group[] = [];
  [-1.72, 1.72].forEach((xPos) => {
    const nacelleGroup = new THREE.Group();
    nacelleGroup.position.set(xPos, 0.28, 0.52);

    const nacPts = [
      new THREE.Vector2(0.0, 0.85),
      new THREE.Vector2(0.19, 0.72),
      new THREE.Vector2(0.24, 0.35),
      new THREE.Vector2(0.23, -0.35),
      new THREE.Vector2(0.15, -0.82),
      new THREE.Vector2(0.06, -0.95),
      new THREE.Vector2(0.0, -0.95),
    ].reverse();
    const nacGeo = trackGeo(new THREE.LatheGeometry(nacPts, 20));
    nacGeo.rotateX(Math.PI / 2);
    const nacMesh = new THREE.Mesh(nacGeo, matNacelle);
    nacMesh.userData.partId = 'engines';
    nacMesh.castShadow = !isSoftwareGl;
    clickableMeshes.push(nacMesh);
    nacelleGroup.add(nacMesh);

    // Exhaust stub
    const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.07, 0.25, 12));
    exhaustGeo.rotateX(Math.PI / 2.2);
    const exhaust = new THREE.Mesh(exhaustGeo, matGearStrut);
    exhaust.position.set(0, -0.14, -0.68);
    exhaust.userData.partId = 'engines';
    clickableMeshes.push(exhaust);
    nacelleGroup.add(exhaust);

    // 5-Blade Propeller Assembly
    const propGroup = new THREE.Group();
    propGroup.position.set(0, 0, 0.88);

    const spinnerGeo = trackGeo(new THREE.ConeGeometry(0.145, 0.32, 20));
    spinnerGeo.rotateX(Math.PI / 2);
    const spinner = new THREE.Mesh(spinnerGeo, matSpinner);
    spinner.position.set(0, 0, 0.14);
    spinner.userData.partId = 'engines';
    clickableMeshes.push(spinner);
    propGroup.add(spinner);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.quadraticCurveTo(0.09, 0.38, 0.045, 0.74);
    bladeShape.quadraticCurveTo(0, 0.8, -0.045, 0.74);
    bladeShape.quadraticCurveTo(-0.07, 0.35, 0, 0);
    const bladeGeo = trackGeo(
      new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.005,
        bevelSegments: 1,
      })
    );

    for (let b = 0; b < 5; b++) {
      const bladeHolder = new THREE.Group();
      bladeHolder.rotation.z = (b * Math.PI * 2) / 5;
      const blade = new THREE.Mesh(bladeGeo, matPropBlade);
      blade.rotation.y = 0.35; // Pitch twist
      blade.userData.partId = 'engines';
      clickableMeshes.push(blade);
      bladeHolder.add(blade);
      propGroup.add(bladeHolder);
    }

    propellers.push(propGroup);
    nacelleGroup.add(propGroup);
    partGroups.engines.add(nacelleGroup);
  });

  // 4. TAIL EMPENNAGE (Swept Vertical Stabilizer + Horizontal Tailplanes)
  const vFinShape = new THREE.Shape();
  vFinShape.moveTo(0, 0);
  vFinShape.lineTo(-1.05, 0);
  vFinShape.lineTo(-1.35, 1.15);
  vFinShape.lineTo(-0.85, 1.15);
  vFinShape.closePath();

  const vFinGeo = trackGeo(
    new THREE.ExtrudeGeometry(vFinShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    })
  );
  vFinGeo.rotateY(Math.PI / 2);
  vFinGeo.translate(-0.035, 0, 0);
  const vFinMesh = new THREE.Mesh(vFinGeo, matTail);
  vFinMesh.position.set(0, 0.24, -2.05);
  registerPartMesh('tail', vFinMesh);

  // Horizontal Tailplanes (Left & Right)
  const hTailShape = createAirfoilShape(0.62, 0.07);
  [-1, 1].forEach((side) => {
    const hTailGeo = trackGeo(
      new THREE.ExtrudeGeometry(hTailShape, {
        depth: 1.48,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 2,
      })
    );
    hTailGeo.rotateY(side === 1 ? Math.PI / 2 : -Math.PI / 2);
    const hTailMesh = new THREE.Mesh(hTailGeo, matTail);
    hTailMesh.position.set(side * 0.1, 0.24, -2.65);
    hTailMesh.rotation.z = side * 0.14; // Slight dihedral
    hTailMesh.rotation.y = side * -0.18;
    registerPartMesh('tail', hTailMesh);
  });

  // 5. DORSAL SATCOM RADOME
  const satcomGeo = trackGeo(new THREE.SphereGeometry(0.32, 24, 18));
  satcomGeo.scale(0.82, 0.56, 2.35);
  const satcomMesh = new THREE.Mesh(satcomGeo, matSatcom);
  satcomMesh.position.set(0, 0.48, 1.35);
  registerPartMesh('satcom', satcomMesh);

  // 6. VENTRAL EO/IR ELECTRO-OPTICAL SENSOR GIMBAL
  const turretMountGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.17, 0.16, 18));
  const turretMount = new THREE.Mesh(turretMountGeo, matSensorBody);
  turretMount.position.set(0, -0.16, 1.75);
  registerPartMesh('sensors', turretMount);

  const gimbalBallGeo = trackGeo(new THREE.SphereGeometry(0.185, 22, 18));
  const gimbalBall = new THREE.Mesh(gimbalBallGeo, matSensorBody);
  gimbalBall.position.set(0, -0.32, 1.75);
  registerPartMesh('sensors', gimbalBall);

  const lensDomeGeo = trackGeo(new THREE.SphereGeometry(0.11, 18, 14));
  const lensDome = new THREE.Mesh(lensDomeGeo, matSensorGlass);
  lensDome.position.set(0, -0.33, 1.87);
  registerPartMesh('sensors', lensDome);

  // 7. CONTROL SURFACES (Animated Ailerons, Elevators, Rudder)
  const createControlSurface = (width: number, chord: number, pos: [number, number, number], rotY = 0, rotZ = 0) => {
    const pivot = new THREE.Group();
    pivot.position.set(...pos);
    pivot.rotation.y = rotY;
    pivot.rotation.z = rotZ;

    const geo = trackGeo(new THREE.BoxGeometry(width, 0.04, chord));
    geo.translate(0, 0, -chord / 2); // Hinge along leading edge
    const mesh = new THREE.Mesh(geo, matSurface);
    mesh.userData.partId = 'surfaces';
    mesh.castShadow = !isSoftwareGl;
    clickableMeshes.push(mesh);
    pivot.add(mesh);
    partGroups.surfaces.add(pivot);
    return pivot;
  };

  const leftAileron = createControlSurface(1.45, 0.22, [-3.9, 0.45, -0.68], 0.14, -0.075);
  const rightAileron = createControlSurface(1.45, 0.22, [3.9, 0.45, -0.68], -0.14, 0.075);
  const leftFlap = createControlSurface(1.25, 0.24, [-1.1, 0.29, -0.58], 0.05, -0.03);
  const rightFlap = createControlSurface(1.25, 0.24, [1.1, 0.29, -0.58], -0.05, 0.03);
  const leftElevator = createControlSurface(1.1, 0.18, [-0.82, 0.34, -3.02], 0.18, -0.14);
  const rightElevator = createControlSurface(1.1, 0.18, [0.82, 0.34, -3.02], -0.18, 0.14);

  const rudderPivot = new THREE.Group();
  rudderPivot.position.set(0, 0.82, -3.12);
  const rudderGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.96, 0.24));
  rudderGeo.translate(0, 0, -0.12);
  const rudderMesh = new THREE.Mesh(rudderGeo, matSurface);
  rudderMesh.userData.partId = 'surfaces';
  clickableMeshes.push(rudderMesh);
  rudderPivot.add(rudderMesh);
  partGroups.surfaces.add(rudderPivot);

  // 8. TRICYCLE LANDING GEAR
  const addWheelAssembly = (x: number, y: number, z: number, wheelR: number) => {
    const strutGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.028, 0.56, 12));
    const strut = new THREE.Mesh(strutGeo, matGearStrut);
    strut.position.set(x, y + 0.26, z);
    registerPartMesh('gear', strut);

    const tireGeo = trackGeo(new THREE.CylinderGeometry(wheelR, wheelR, 0.09, 18));
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, matGearTire);
    tire.position.set(x, y, z);
    registerPartMesh('gear', tire);
  };
  addWheelAssembly(0, -0.58, 1.95, 0.14);
  addWheelAssembly(-0.68, -0.58, -0.35, 0.18);
  addWheelAssembly(0.68, -0.58, -0.35, 0.18);

  // Assemble all 8 part groups into root
  (Object.keys(partGroups) as AircraftPartId[]).forEach((key) => {
    root.add(partGroups[key]);
  });

  // 9. AIRFLOW & LIFT 3D VISUALIZATION GROUP
  const airflowGroup = new THREE.Group();
  const airflowCurves: THREE.CatmullRomCurve3[] = [];
  const streamlineMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.32,
    })
  );

  const wingStations = [-4.0, -2.7, -1.2, 1.2, 2.7, 4.0];
  wingStations.forEach((x) => {
    const yBase = 0.28 + Math.abs(x) * 0.055;
    // Upper streamlined flow (faster curvature over airfoil)
    const upperCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, yBase + 0.05, 2.3),
      new THREE.Vector3(x, yBase + 0.22, 0.9),
      new THREE.Vector3(x, yBase + 0.34, 0.05),
      new THREE.Vector3(x, yBase + 0.12, -0.9),
      new THREE.Vector3(x, yBase - 0.14, -2.3),
    ]);
    airflowCurves.push(upperCurve);
    const upperTube = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(upperCurve, 28, 0.014, 6, false)), streamlineMat);
    airflowGroup.add(upperTube);

    // Lower flow
    const lowerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, yBase - 0.14, 2.3),
      new THREE.Vector3(x, yBase - 0.16, 0.8),
      new THREE.Vector3(x, yBase - 0.18, 0.0),
      new THREE.Vector3(x, yBase - 0.22, -1.0),
      new THREE.Vector3(x, yBase - 0.32, -2.3),
    ]);
    airflowCurves.push(lowerCurve);
    const lowerTube = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(lowerCurve, 24, 0.012, 6, false)), streamlineMat);
    airflowGroup.add(lowerTube);
  });

  // Instanced particles moving along airflow curves
  const particleCount = airflowCurves.length * 4;
  const particleGeo = trackGeo(new THREE.SphereGeometry(0.042, 8, 8));
  const particleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
    })
  );
  const airflowParticles = new THREE.InstancedMesh(particleGeo, particleMat, particleCount);
  airflowParticles.frustumCulled = false;
  airflowGroup.add(airflowParticles);

  // 4 Aerodynamic Force Arrows
  const liftArrow = createForceArrow(0x10b981); // Lift (Emerald)
  liftArrow.position.set(0, 0.45, 0.05);

  const weightArrow = createForceArrow(0xe2e8f0); // Weight (White/Slate)
  weightArrow.position.set(0, -0.1, 0.05);
  weightArrow.rotation.x = Math.PI;

  const thrustArrow = createForceArrow(0x38bdf8); // Thrust (Sky)
  thrustArrow.position.set(0, 0.25, 1.3);
  thrustArrow.rotation.x = Math.PI / 2;

  const dragArrow = createForceArrow(0xef4444); // Drag (Crimson)
  dragArrow.position.set(0, 0.25, -1.3);
  dragArrow.rotation.x = -Math.PI / 2;

  airflowGroup.add(liftArrow, weightArrow, thrustArrow, dragArrow);
  airflowGroup.visible = false;
  root.add(airflowGroup);

  // 10. PROPULSION FLOW GROUP (Slipstream rings & intake particles)
  const propulsionGroup = new THREE.Group();
  const propParticleCount = 36;
  const propPartGeo = trackGeo(new THREE.SphereGeometry(0.036, 8, 8));
  const propPartMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399 }));
  const propulsionParticles = new THREE.InstancedMesh(propPartGeo, propPartMat, propParticleCount);
  propulsionParticles.frustumCulled = false;
  propulsionGroup.add(propulsionParticles);
  propulsionGroup.visible = false;
  root.add(propulsionGroup);

  // Track original emissive colors for highlighting
  const highlightClockColor = new THREE.Color();

  const updateAnimation: AkinciModelBundle['updateAnimation'] = ({
    elapsed,
    delta,
    isPlaying,
    explodeAmount,
    selectedPart,
    hoveredPart,
    mode,
    angleOfAttackDeg,
    throttlePct,
  }) => {
    const throttleFactor = 0.25 + (throttlePct / 100) * 1.45;

    // 1. Spin propellers smoothly
    if (isPlaying) {
      const spinSpeed = 16 * throttleFactor;
      propellers[0].rotation.z += delta * spinSpeed;
      propellers[1].rotation.z -= delta * spinSpeed; // Counter-visual balance
    }

    // 2. Smooth exploded view offset & subtle model pitch in airflow mode
    const targetPitch = mode === 'airflow' ? THREE.MathUtils.degToRad(angleOfAttackDeg) * 0.65 : 0;
    root.rotation.x = THREE.MathUtils.damp(root.rotation.x, -targetPitch, 7, delta);

    (Object.keys(partGroups) as AircraftPartId[]).forEach((partId) => {
      const group = partGroups[partId];
      const base = partBasePositions[partId];
      const dir = partExplodeDirs[partId];
      const tx = base.x + dir.x * explodeAmount;
      const ty = base.y + dir.y * explodeAmount;
      const tz = base.z + dir.z * explodeAmount;
      group.position.x = THREE.MathUtils.damp(group.position.x, tx, 8, delta);
      group.position.y = THREE.MathUtils.damp(group.position.y, ty, 8, delta);
      group.position.z = THREE.MathUtils.damp(group.position.z, tz, 8, delta);

      // Highlight selected / hovered part
      const isSelected = selectedPart === partId;
      const isHovered = hoveredPart === partId;
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mat = obj.material as THREE.MeshStandardMaterial;
          if (!mat || !mat.emissive) return;
          if (isSelected) {
            const pulse = 0.28 + Math.sin(elapsed * 4) * 0.08;
            highlightClockColor.setHex(0x008b3d);
            mat.emissive.lerp(highlightClockColor, 0.25);
            mat.emissiveIntensity = pulse;
          } else if (isHovered) {
            highlightClockColor.setHex(0x38bdf8);
            mat.emissive.lerp(highlightClockColor, 0.2);
            mat.emissiveIntensity = 0.2;
          } else {
            highlightClockColor.setHex(0x000000);
            mat.emissive.lerp(highlightClockColor, 0.2);
            mat.emissiveIntensity = 0;
          }
        }
      });
    });

    // 3. Gentle control surface educational motion
    if (isPlaying && mode !== 'propulsion') {
      const wave = Math.sin(elapsed * 1.4);
      leftAileron.rotation.x = wave * 0.22;
      rightAileron.rotation.x = -wave * 0.22;
      const elevAngle = mode === 'airflow' ? -THREE.MathUtils.degToRad(angleOfAttackDeg) * 1.1 : Math.cos(elapsed * 1.1) * 0.16;
      leftElevator.rotation.x = elevAngle;
      rightElevator.rotation.x = elevAngle;
      rudderPivot.rotation.y = Math.sin(elapsed * 0.9) * 0.2;
    }

    // 4. Airflow & Force Arrows mode
    airflowGroup.visible = mode === 'airflow';
    if (mode === 'airflow') {
      const aoaNorm = THREE.MathUtils.clamp((angleOfAttackDeg + 4) / 18, 0.2, 1.35);
      const speedScale = 0.75 + throttlePct / 160;
      const liftMag = THREE.MathUtils.clamp(aoaNorm * speedScale * 1.15, 0.35, 1.85);
      const dragMag = THREE.MathUtils.clamp((0.35 + aoaNorm * aoaNorm * 0.75) * speedScale, 0.35, 1.75);
      const thrustMag = THREE.MathUtils.clamp(0.45 + (throttlePct / 100) * 1.3, 0.4, 1.75);

      liftArrow.scale.set(1, liftMag, 1);
      weightArrow.scale.set(1, 0.95, 1);
      thrustArrow.scale.set(1, thrustMag, 1);
      dragArrow.scale.set(1, dragMag, 1);

      const flowSpeed = 0.42 * throttleFactor;
      for (let i = 0; i < particleCount; i++) {
        const curveIdx = Math.floor(i / 4);
        const slot = i % 4;
        const isUpper = curveIdx % 2 === 0;
        const speedMult = isUpper ? 1.35 : 0.92;
        const t = ((elapsed * flowSpeed * speedMult + slot * 0.25) % 1 + 1) % 1;
        airflowCurves[curveIdx].getPointAt(t, _vec3);
        _color.setHex(isUpper ? 0x38bdf8 : 0x94a3b8);
        _scale.setScalar(isUpper ? 1.1 : 0.85);
        _mat4.compose(_vec3, _quat, _scale);
        airflowParticles.setMatrixAt(i, _mat4);
        airflowParticles.setColorAt(i, _color);
      }
      airflowParticles.instanceMatrix.needsUpdate = true;
      if (airflowParticles.instanceColor) airflowParticles.instanceColor.needsUpdate = true;
    }

    // 5. Propulsion Flow mode
    propulsionGroup.visible = mode === 'propulsion';
    if (mode === 'propulsion') {
      for (let i = 0; i < propParticleCount; i++) {
        const engineSide = i < propParticleCount / 2 ? -1.72 : 1.72;
        const idx = i % (propParticleCount / 2);
        const t = ((elapsed * 0.68 * throttleFactor + idx / (propParticleCount / 2)) % 1 + 1) % 1;
        // Stream from front intake (z = +2.4) through prop (z = +1.4) to slipstream wake (z = -2.2)
        const z = THREE.MathUtils.lerp(2.5, -2.4, t);
        const swirl = t > 0.24 ? (t - 0.24) * 10 * (engineSide > 0 ? 1 : -1) : 0;
        const radius = t < 0.24 ? 0.35 - t * 0.4 : 0.42 + Math.sin(idx) * 0.14;
        _vec3.set(
          engineSide + Math.cos(swirl + idx * 0.9) * radius,
          0.28 + Math.sin(swirl + idx * 0.9) * radius,
          z
        );
        _scale.setScalar(t > 0.24 ? 1.15 : 0.75);
        _mat4.compose(_vec3, _quat, _scale);
        propulsionParticles.setMatrixAt(i, _mat4);
        _color.setHex(t > 0.24 ? 0x10b981 : 0x38bdf8);
        propulsionParticles.setColorAt(i, _color);
      }
      propulsionParticles.instanceMatrix.needsUpdate = true;
      if (propulsionParticles.instanceColor) propulsionParticles.instanceColor.needsUpdate = true;
    }
  };

  const dispose = () => {
    geometriesToDispose.forEach((g) => g.dispose());
    materialsToDispose.forEach((m) => m.dispose());
    texturesToDispose.forEach((t) => t.dispose());
  };

  let gearFactor = 1;
  const applyFlightSimControls: AkinciModelBundle['applyFlightSimControls'] = ({
    delta,
    leftRpmPct,
    rightRpmPct,
    rollCmd,
    pitchCmd,
    yawCmd,
    flapsDeg,
    gearDeployed,
  }) => {
    // Independent twin turboprop propeller rotation
    propellers[0].rotation.z += delta * (leftRpmPct / 100) * 34;
    propellers[1].rotation.z -= delta * (rightRpmPct / 100) * 34;

    // Deflect primary control surfaces visually based on pilot / autopilot commands
    const targetAileron = THREE.MathUtils.clamp(rollCmd, -1, 1) * 0.42;
    leftAileron.rotation.x = THREE.MathUtils.damp(leftAileron.rotation.x, targetAileron, 12, delta);
    rightAileron.rotation.x = THREE.MathUtils.damp(rightAileron.rotation.x, -targetAileron, 12, delta);

    const targetElevator = THREE.MathUtils.clamp(-pitchCmd, -1, 1) * 0.4;
    leftElevator.rotation.x = THREE.MathUtils.damp(leftElevator.rotation.x, targetElevator, 12, delta);
    rightElevator.rotation.x = THREE.MathUtils.damp(rightElevator.rotation.x, targetElevator, 12, delta);

    const targetRudder = THREE.MathUtils.clamp(-yawCmd, -1, 1) * 0.42;
    rudderPivot.rotation.y = THREE.MathUtils.damp(rudderPivot.rotation.y, targetRudder, 12, delta);

    // Flaps deploy downward (+X rotation on trailing-edge hinge)
    const targetFlap = THREE.MathUtils.degToRad(flapsDeg) * 0.9;
    leftFlap.rotation.x = THREE.MathUtils.damp(leftFlap.rotation.x, targetFlap, 8, delta);
    rightFlap.rotation.x = THREE.MathUtils.damp(rightFlap.rotation.x, targetFlap, 8, delta);

    // Smooth landing gear retraction into fuselage belly
    gearFactor = THREE.MathUtils.damp(gearFactor, gearDeployed ? 1 : 0, 6, delta);
    partGroups.gear.scale.set(1, Math.max(0.02, gearFactor), 1);
    partGroups.gear.position.y = (1 - gearFactor) * 0.45;
    partGroups.gear.visible = gearFactor > 0.05;
  };

  return {
    root,
    partGroups,
    clickableMeshes,
    propellers,
    controlSurfaces: {
      leftAileron,
      rightAileron,
      leftElevator,
      rightElevator,
      rudder: rudderPivot,
      leftFlap,
      rightFlap,
    },
    airflowGroup,
    airflowParticles,
    airflowCurves,
    forceArrows: {
      lift: liftArrow,
      weight: weightArrow,
      thrust: thrustArrow,
      drag: dragArrow,
    },
    propulsionGroup,
    propulsionParticles,
    applyFlightSimControls,
    updateAnimation,
    dispose,
  };
}
