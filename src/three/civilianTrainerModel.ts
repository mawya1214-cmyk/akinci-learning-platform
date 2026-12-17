import * as THREE from 'three';

export interface CivilianTrainerBundle {
  root: THREE.Group;
  propeller: THREE.Group;
  leftAileron: THREE.Object3D;
  rightAileron: THREE.Object3D;
  elevator: THREE.Object3D;
  rudder: THREE.Object3D;
  dispose: () => void;
}

export function buildCivilianTrainerModel(isSoftwareGl: boolean): CivilianTrainerBundle {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Distinct bright civilian educational research livery (White + Sudan Green + Safety Orange)
  const matWhite = trackM(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 }));
  const matGreen = trackM(new THREE.MeshStandardMaterial({ color: 0x008b3d, roughness: 0.4, metalness: 0.12 }));
  const matOrange = trackM(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42, metalness: 0.1 }));
  const matDark = trackM(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.45 }));
  const matCanopy = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.1,
      metalness: 0.05,
      clearcoat: 1.0,
      transmission: isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: isSoftwareGl ? 0.52 : 1.0,
    })
  );

  // Fuselage (rounded civilian trainer cabin tapering to tail boom)
  const fusePts = [
    new THREE.Vector2(0, 2.1),
    new THREE.Vector2(0.18, 1.95),
    new THREE.Vector2(0.32, 1.4),
    new THREE.Vector2(0.35, 0.4),
    new THREE.Vector2(0.24, -0.7),
    new THREE.Vector2(0.14, -1.9),
    new THREE.Vector2(0.06, -2.5),
    new THREE.Vector2(0, -2.55),
  ].reverse();
  const fuseGeo = trackG(new THREE.LatheGeometry(fusePts, 24));
  fuseGeo.rotateX(Math.PI / 2);
  const fuseMesh = new THREE.Mesh(fuseGeo, matWhite);
  fuseMesh.castShadow = !isSoftwareGl;
  root.add(fuseMesh);

  // Safety orange nose cowl & green side stripe
  const cowlGeo = trackG(new THREE.CylinderGeometry(0.19, 0.27, 0.38, 22));
  cowlGeo.rotateX(Math.PI / 2);
  const cowl = new THREE.Mesh(cowlGeo, matOrange);
  cowl.position.set(0, 0, 1.82);
  root.add(cowl);

  const canopyGeo = trackG(new THREE.SphereGeometry(0.3, 20, 14));
  canopyGeo.scale(0.88, 0.72, 1.75);
  const canopy = new THREE.Mesh(canopyGeo, matCanopy);
  canopy.position.set(0, 0.26, 0.65);
  root.add(canopy);

  // High straight educational wing (stable civil trainer layout)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.45, 0);
  wingShape.bezierCurveTo(0.2, 0.14, -0.2, 0.11, -0.45, 0.01);
  wingShape.bezierCurveTo(-0.2, -0.03, 0.2, -0.04, 0.45, 0);

  const wingGeo = trackG(
    new THREE.ExtrudeGeometry(wingShape, {
      depth: 5.4,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 2,
    })
  );
  wingGeo.rotateY(Math.PI / 2);
  wingGeo.translate(-2.7, 0.36, 0.15);
  const wingMesh = new THREE.Mesh(wingGeo, matWhite);
  wingMesh.castShadow = !isSoftwareGl;
  root.add(wingMesh);

  // High-visibility Sudan-green wingtips
  [-2.75, 2.75].forEach((x) => {
    const tipGeo = trackG(new THREE.BoxGeometry(0.35, 0.08, 0.85));
    const tip = new THREE.Mesh(tipGeo, matGreen);
    tip.position.set(x, 0.39, 0.15);
    root.add(tip);
  });

  // Wing struts (high-wing trainer visual cue)
  [-1.2, 1.2].forEach((x) => {
    const strutGeo = trackG(new THREE.CylinderGeometry(0.022, 0.022, 1.15, 8));
    const strut = new THREE.Mesh(strutGeo, matDark);
    strut.position.set(x * 0.65, 0.14, 0.18);
    strut.rotation.z = x > 0 ? -1.12 : 1.12;
    root.add(strut);
  });

  // Single nose 3-blade civilian propeller
  const propeller = new THREE.Group();
  propeller.position.set(0, 0, 2.06);
  const spinnerGeo = trackG(new THREE.ConeGeometry(0.11, 0.24, 16));
  spinnerGeo.rotateX(Math.PI / 2);
  propeller.add(new THREE.Mesh(spinnerGeo, matDark));

  for (let i = 0; i < 3; i++) {
    const bladeHolder = new THREE.Group();
    bladeHolder.rotation.z = (i * Math.PI * 2) / 3;
    const bGeo = trackG(new THREE.BoxGeometry(0.08, 0.62, 0.018));
    bGeo.translate(0, 0.32, 0);
    const blade = new THREE.Mesh(bGeo, matDark);
    blade.rotation.y = 0.28;
    bladeHolder.add(blade);
    propeller.add(bladeHolder);
  }
  root.add(propeller);

  // Tail Stabilizers
  const hTailGeo = trackG(new THREE.BoxGeometry(1.9, 0.05, 0.5));
  const hTail = new THREE.Mesh(hTailGeo, matWhite);
  hTail.position.set(0, 0.1, -2.2);
  root.add(hTail);

  const vFinShape = new THREE.Shape();
  vFinShape.moveTo(0, 0);
  vFinShape.lineTo(-0.7, 0);
  vFinShape.lineTo(-0.85, 0.78);
  vFinShape.lineTo(-0.45, 0.78);
  vFinShape.closePath();
  const vFinGeo = trackG(
    new THREE.ExtrudeGeometry(vFinShape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01 })
  );
  vFinGeo.rotateY(Math.PI / 2);
  vFinGeo.translate(-0.025, 0.1, -1.75);
  root.add(new THREE.Mesh(vFinGeo, matGreen));

  // Animated Control Surfaces
  const leftAileron = new THREE.Group();
  leftAileron.position.set(-2.0, 0.39, -0.32);
  const ailGeo = trackG(new THREE.BoxGeometry(0.95, 0.04, 0.16));
  ailGeo.translate(0, 0, -0.08);
  leftAileron.add(new THREE.Mesh(ailGeo, matOrange));
  root.add(leftAileron);

  const rightAileron = new THREE.Group();
  rightAileron.position.set(2.0, 0.39, -0.32);
  rightAileron.add(new THREE.Mesh(ailGeo, matOrange));
  root.add(rightAileron);

  const elevator = new THREE.Group();
  elevator.position.set(0, 0.1, -2.45);
  const elevGeo = trackG(new THREE.BoxGeometry(1.7, 0.04, 0.16));
  elevGeo.translate(0, 0, -0.08);
  elevator.add(new THREE.Mesh(elevGeo, matOrange));
  root.add(elevator);

  const rudder = new THREE.Group();
  rudder.position.set(0, 0.48, -2.45);
  const rudGeo = trackG(new THREE.BoxGeometry(0.05, 0.72, 0.18));
  rudGeo.translate(0, 0, -0.09);
  rudder.add(new THREE.Mesh(rudGeo, matOrange));
  root.add(rudder);

  // Fixed civilian tricycle landing gear
  const addGear = (x: number, y: number, z: number) => {
    const sGeo = trackG(new THREE.CylinderGeometry(0.022, 0.022, 0.45, 8));
    const s = new THREE.Mesh(sGeo, matDark);
    s.position.set(x, y + 0.22, z);
    const wGeo = trackG(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 14));
    wGeo.rotateZ(Math.PI / 2);
    const w = new THREE.Mesh(wGeo, matDark);
    w.position.set(x, y, z);
    root.add(s, w);
  };
  addGear(0, -0.5, 1.3);
  addGear(-0.55, -0.5, -0.1);
  addGear(0.55, -0.5, -0.1);

  return {
    root,
    propeller,
    leftAileron,
    rightAileron,
    elevator,
    rudder,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
