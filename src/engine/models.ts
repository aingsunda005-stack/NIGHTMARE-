import * as THREE from 'three';
import type { ItemType, MonsterAIState, PlayerAnimState } from '../game/types';

export interface SurvivorRig {
  group: THREE.Group;
  head: THREE.Group;
  torso: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  flashlightMount: THREE.Object3D;
  flashlightBeam: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
}

export interface WatcherRig {
  group: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  eyes: THREE.Mesh[];
}

export interface CrowRig {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  speed: number;
  phase: number;
}

const SURVIVOR_PALETTES: Record<string, { coat: number; pants: number; accent: number; skin: number }> = {
  survivor_jacket: { coat: 0x2b363c, pants: 0x1a1e22, accent: 0x8b5a2b, skin: 0xc99c80 },
  survivor_paramedic: { coat: 0x1d3b42, pants: 0x162228, accent: 0x9e1b1b, skin: 0xd1a48a },
  survivor_hazmat: { coat: 0x8e7220, pants: 0x625019, accent: 0x191b1d, skin: 0x24282c },
  survivor_detective: { coat: 0x3b2c25, pants: 0x1e1a18, accent: 0x6b7280, skin: 0xc29377 },
};

function makeContactShadow(radius: number): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 18);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.015;
  return mesh;
}

export function createSurvivorRig(characterId: string, withSpotLight = true): SurvivorRig {
  const pal = SURVIVOR_PALETTES[characterId] || SURVIVOR_PALETTES.survivor_jacket;
  const group = new THREE.Group();
  group.add(makeContactShadow(0.45));

  const coatMat = new THREE.MeshStandardMaterial({ color: pal.coat, roughness: 0.78, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pal.pants, roughness: 0.85, metalness: 0.04 });
  const accentMat = new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.38, metalness: 0.35 });
  const skinMat = new THREE.MeshStandardMaterial({ color: pal.skin, roughness: 0.65, metalness: 0.02 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.45, metalness: 0.25 });

  // Torso pivot at hip height (0.85)
  const torso = new THREE.Group();
  torso.position.y = 0.85;
  group.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.26), coatMat);
  chest.position.y = 0.28;
  chest.castShadow = true;
  torso.add(chest);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.1, 10), accentMat);
  collar.position.y = 0.57;
  torso.add(collar);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.16), accentMat);
  backpack.position.set(0, 0.28, -0.2);
  backpack.castShadow = true;
  torso.add(backpack);

  // Head
  const head = new THREE.Group();
  head.position.y = 0.64;
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), skinMat);
  skull.position.y = 0.14;
  skull.castShadow = true;
  head.add(skull);

  const capOrHood = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    coatMat
  );
  capOrHood.position.y = 0.15;
  head.add(capOrHood);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.12, 0.84, 0);
  group.add(leftLeg);
  const lThigh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.17), pantsMat);
  lThigh.position.y = -0.36;
  lThigh.castShadow = true;
  leftLeg.add(lThigh);
  const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.14, 0.24), bootMat);
  lBoot.position.set(0, -0.76, 0.03);
  leftLeg.add(lBoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.12, 0.84, 0);
  group.add(rightLeg);
  const rThigh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.17), pantsMat);
  rThigh.position.y = -0.36;
  rThigh.castShadow = true;
  rightLeg.add(rThigh);
  const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.14, 0.24), bootMat);
  rBoot.position.set(0, -0.76, 0.03);
  rightLeg.add(rBoot);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.3, 0.5, 0);
  torso.add(leftArm);
  const lArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.54, 0.14), coatMat);
  lArmMesh.position.y = -0.24;
  lArmMesh.castShadow = true;
  leftArm.add(lArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.3, 0.5, 0);
  torso.add(rightArm);
  const rArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.54, 0.14), coatMat);
  rArmMesh.position.y = -0.24;
  rArmMesh.castShadow = true;
  rightArm.add(rArmMesh);

  // Flashlight in right hand
  const flashlightMount = new THREE.Group();
  flashlightMount.position.set(0, -0.48, 0.14);
  flashlightMount.rotation.x = Math.PI / 2;
  rightArm.add(flashlightMount);

  const torchBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.026, 0.2, 10),
    new THREE.MeshStandardMaterial({ color: 0x222629, metalness: 0.8, roughness: 0.25 })
  );
  flashlightMount.add(torchBody);

  const torchLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.02, 10),
    new THREE.MeshStandardMaterial({ color: 0xfff3d4, emissive: 0xffd78c, emissiveIntensity: 1.5 })
  );
  torchLens.position.y = 0.1;
  flashlightMount.add(torchLens);

  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0, 0, 12);
  group.add(flashlightTarget);

  const flashlightBeam = new THREE.SpotLight(0xffe7ba, withSpotLight ? 38 : 0, 32, Math.PI / 5.2, 0.52, 1.5);
  flashlightBeam.position.set(0, 1.4, 0.2);
  flashlightBeam.target = flashlightTarget;
  if (withSpotLight) {
    group.add(flashlightBeam);
  }

  return {
    group,
    head,
    torso,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    flashlightMount,
    flashlightBeam,
    flashlightTarget,
  };
}

export function animateSurvivorRig(
  rig: SurvivorRig,
  anim: PlayerAnimState,
  elapsed: number,
  dt: number
): void {
  const speed = anim.sprinting ? 11.5 : anim.moving ? 6.8 : 1.6;
  const swing = anim.moving ? (anim.sprinting ? 0.85 : 0.48) : 0.04;
  const cycle = Math.sin(elapsed * speed);

  const targetCrouchY = anim.dead ? 0.2 : anim.crouching ? 0.55 : 0.85;
  rig.torso.position.y = THREE.MathUtils.damp(rig.torso.position.y, targetCrouchY, 10, dt);

  if (anim.dead) {
    rig.group.rotation.x = THREE.MathUtils.damp(rig.group.rotation.x, -Math.PI / 2, 7, dt);
    return;
  } else {
    rig.group.rotation.x = THREE.MathUtils.damp(rig.group.rotation.x, 0, 10, dt);
  }

  // Legs
  if (anim.jumping) {
    rig.leftLeg.rotation.x = -0.35;
    rig.rightLeg.rotation.x = 0.4;
  } else {
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, cycle * swing, 12, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -cycle * swing, 12, dt);
  }

  // Arms & flashlight hold
  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -cycle * swing * 0.8, 12, dt);
  const rightArmTargetX = anim.interacting
    ? -1.25
    : anim.flashlightOn
    ? -1.1 + Math.sin(elapsed * 2.4) * 0.03
    : cycle * swing * 0.8;
  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, rightArmTargetX, 12, dt);

  // Subtle breathing + hurt recoil
  const breath = Math.sin(elapsed * 2.1) * 0.012;
  rig.torso.rotation.x = anim.hurtTimer > 0 ? -0.35 : anim.crouching ? 0.24 : breath;
  rig.head.rotation.y = Math.sin(elapsed * 0.9) * 0.14;
  rig.head.rotation.x = Math.sin(elapsed * 1.4) * 0.05;

  rig.flashlightBeam.intensity = anim.flashlightOn ? 38 : 0;
}

export function createWatcherRig(): WatcherRig {
  const group = new THREE.Group();
  group.add(makeContactShadow(0.75));

  const fleshMat = new THREE.MeshStandardMaterial({
    color: 0x1a1718,
    roughness: 0.72,
    metalness: 0.12,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0x5c534c,
    roughness: 0.45,
    metalness: 0.15,
  });
  const shroudMat = new THREE.MeshStandardMaterial({
    color: 0x0b0c0d,
    roughness: 0.95,
    metalness: 0.02,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xff2424,
    emissive: 0xff1e1e,
    emissiveIntensity: 3.4,
    roughness: 0.2,
  });

  // Tall hunched torso (~2.35m total)
  const torso = new THREE.Group();
  torso.position.y = 1.1;
  group.add(torso);

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.98, 10), fleshMat);
  spine.position.y = 0.48;
  spine.rotation.x = 0.22;
  spine.castShadow = true;
  torso.add(spine);

  // Ribcage struts
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.2 - i * 0.015, 0.022, 6, 12, Math.PI * 1.35), boneMat);
    rib.position.set(0, 0.24 + i * 0.16, 0.06);
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = -Math.PI * 0.18;
    torso.add(rib);
  }

  // Tattered shroud cloak
  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.44, 1.15, 9, 1, true), shroudMat);
  cloak.position.set(0, 0.15, -0.05);
  torso.add(cloak);

  // Gaunt Skull Head
  const head = new THREE.Group();
  head.position.set(0, 1.0, 0.14);
  torso.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), boneMat);
  cranium.scale.set(0.85, 1.18, 1.0);
  cranium.castShadow = true;
  head.add(cranium);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), boneMat);
  jaw.position.set(0, -0.14, 0.06);
  head.add(jaw);

  const eyes: THREE.Mesh[] = [];
  for (const sx of [-0.065, 0.065]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    eye.position.set(sx, 0.03, 0.165);
    head.add(eye);
    eyes.push(eye);
  }

  // Elongated Clawed Arms
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.32, 0.85, 0.06);
    torso.add(arm);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.65, 8), fleshMat);
    upper.position.y = -0.32;
    upper.castShadow = true;
    arm.add(upper);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.62, 8), boneMat);
    fore.position.set(0, -0.88, 0.12);
    fore.rotation.x = -0.35;
    arm.add(fore);
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.22, 6), boneMat);
      claw.position.set(c * 0.03, -1.2, 0.25);
      claw.rotation.x = Math.PI - 0.35;
      arm.add(claw);
    }
    return arm;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Stilted Legs
  const makeLeg = (side: number) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.18, 1.08, 0);
    group.add(leg);
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.045, 1.08, 8), fleshMat);
    limb.position.y = -0.54;
    limb.castShadow = true;
    leg.add(limb);
    return leg;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  return { group, torso, head, leftArm, rightArm, leftLeg, rightLeg, eyes };
}

export function animateWatcherRig(
  rig: WatcherRig,
  state: MonsterAIState,
  visibleInFog: boolean,
  elapsed: number,
  dt: number
): void {
  const targetScale = visibleInFog ? 1 : 0.02;
  const s = THREE.MathUtils.damp(rig.group.scale.y, targetScale, 8, dt);
  rig.group.scale.set(s, s, s);
  rig.group.visible = s > 0.05;

  const isFast = state === 'CHASE' || state === 'ATTACK';
  const isMoving = state === 'PATROL' || state === 'INVESTIGATE' || state === 'CHASE';
  const freq = isFast ? 10.5 : 4.2;
  const amp = isMoving ? (isFast ? 0.65 : 0.36) : 0.05;
  const cyc = Math.sin(elapsed * freq);

  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, cyc * amp, 10, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -cyc * amp, 10, dt);

  if (state === 'ATTACK') {
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -2.1 + Math.sin(elapsed * 18) * 0.35, 14, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.1 - Math.sin(elapsed * 18) * 0.35, 14, dt);
    rig.torso.rotation.x = 0.35;
  } else if (state === 'CHASE') {
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -1.2 + cyc * 0.4, 10, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -1.2 - cyc * 0.4, 10, dt);
    rig.torso.rotation.x = 0.25;
  } else {
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.25 - cyc * 0.25, 8, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.25 + cyc * 0.25, 8, dt);
    rig.torso.rotation.x = 0.12 + Math.sin(elapsed * 2.2) * 0.04;
  }

  // Head twitch horror vibe
  const twitch = state === 'SEARCH' ? Math.sin(elapsed * 5.0) * 0.6 : Math.sin(elapsed * 13) > 0.94 ? 0.35 : 0;
  rig.head.rotation.z = THREE.MathUtils.damp(rig.head.rotation.z, twitch, 12, dt);
  rig.head.rotation.y = state === 'SEARCH' ? Math.sin(elapsed * 2.8) * 0.55 : 0;
}

export function createCrowRig(): CrowRig {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x0d0f12, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 6), mat);
  body.rotation.x = Math.PI / 2;
  group.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), mat);
  head.position.set(0, 0.05, 0.2);
  group.add(head);

  const wingGeo = new THREE.BoxGeometry(0.38, 0.02, 0.16);
  wingGeo.translate(0.19, 0, 0);
  const leftWing = new THREE.Mesh(wingGeo, mat);
  leftWing.position.set(0.05, 0.02, 0);
  group.add(leftWing);

  const rWingGeo = new THREE.BoxGeometry(0.38, 0.02, 0.16);
  rWingGeo.translate(-0.19, 0, 0);
  const rightWing = new THREE.Mesh(rWingGeo, mat);
  rightWing.position.set(-0.05, 0.02, 0);
  group.add(rightWing);

  return {
    group,
    leftWing,
    rightWing,
    speed: 3.5 + Math.random() * 2.5,
    phase: Math.random() * Math.PI * 2,
  };
}

export function createWheelchairGroup(): THREE.Group {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x626a70, metalness: 0.78, roughness: 0.32 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x1b1d1e, roughness: 0.85, metalness: 0.05 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.58), leather);
  seat.position.y = 0.52;
  seat.castShadow = true;
  g.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.65, 0.08), leather);
  back.position.set(0, 0.86, -0.26);
  back.castShadow = true;
  g.add(back);

  for (const sx of [-0.35, 0.35]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.032, 8, 20), steel);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(sx, 0.34, -0.04);
    wheel.castShadow = true;
    g.add(wheel);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.52), steel);
    arm.position.set(sx * 0.9, 0.72, -0.02);
    g.add(arm);

    const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10), steel);
    caster.rotation.z = Math.PI / 2;
    caster.position.set(sx * 0.82, 0.08, 0.32);
    g.add(caster);
  }
  return g;
}

export function createHospitalBedGroup(): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x454f52, metalness: 0.65, roughness: 0.4 });
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0x565d58, roughness: 0.92, metalness: 0.0 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0x6f756e, roughness: 0.9 });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 2.2), frameMat);
  frame.position.y = 0.5;
  frame.castShadow = true;
  g.add(frame);

  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.2, 2.05), sheetMat);
  mattress.position.y = 0.65;
  g.add(mattress);

  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 0.36), pillowMat);
  pillow.position.set(0, 0.78, -0.75);
  g.add(pillow);

  for (const [lx, lz] of [[-0.5, -1.0], [0.5, -1.0], [-0.5, 1.0], [0.5, 1.0]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 8), frameMat);
    leg.position.set(lx, 0.25, lz);
    g.add(leg);
  }

  const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 0.06), frameMat);
  headboard.position.set(0, 0.8, -1.08);
  g.add(headboard);
  return g;
}

export function createGeneratorGroup(): { group: THREE.Group; wheel: THREE.Mesh; beacon: THREE.Mesh } {
  const group = new THREE.Group();
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x4d3a24, metalness: 0.68, roughness: 0.42 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x202427, metalness: 0.85, roughness: 0.25 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.28, 2.2), ironMat);
  base.position.y = 0.14;
  group.add(base);

  const engine = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 1.55), chassisMat);
  engine.position.y = 0.94;
  engine.castShadow = true;
  group.add(engine);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.2, 10), ironMat);
  exhaust.position.set(0.9, 1.9, -0.4);
  group.add(exhaust);

  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.18, 16), ironMat);
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(-0.6, 0.95, 0.85);
  group.add(wheel);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x9e1b1b,
    emissive: 0x9e1b1b,
    emissiveIntensity: 2.0,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), beaconMat);
  beacon.position.set(0, 1.75, 0.5);
  group.add(beacon);

  return { group, wheel, beacon };
}

export function createItemPickupGroup(type: ItemType): THREE.Group {
  const g = new THREE.Group();

  let color = 0xd49b4b;
  if (type === 'medkit') color = 0xb91c1c;
  else if (type === 'battery') color = 0x2563eb;
  else if (type === 'radio') color = 0x4f776a;
  else if (type === 'clue') color = 0xd6d3c9;
  else if (type === 'key') color = 0xeab308;

  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: type === 'medkit' || type === 'clue' ? 0.1 : 0.65,
  });

  if (type === 'medkit') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.32), mat);
    g.add(box);
    const crossMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.3 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.06), crossMat);
    c1.position.y = 0.13;
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.18), crossMat);
    c2.position.y = 0.13;
    g.add(c1, c2);
  } else if (type === 'battery') {
    const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.32, 12), mat);
    g.add(cell);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 10), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.9 }));
    cap.position.y = 0.18;
    g.add(cap);
  } else if (type === 'clue') {
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.42), mat);
    g.add(paper);
  } else if (type === 'key') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 14), mat);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.03), mat);
    blade.position.y = -0.18;
    g.add(ring, blade);
  } else {
    // Generator parts / fuse / radio
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.28), mat);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.38, 10),
      new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.85, roughness: 0.25 })
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.y = 0.16;
    g.add(core, cap);
  }

  return g;
}
