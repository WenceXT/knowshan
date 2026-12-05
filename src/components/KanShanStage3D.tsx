"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  HoardedItem,
  PetState,
  TouchReactionId,
  TouchZone,
} from "@/types/knowshan";
import {
  buildContouredKnittedScarf,
  buildCuteCodfish,
  buildDetailedGlasses,
  buildFourFingeredArm,
  buildKnittedBeanie,
  buildPlushEarmuffs,
  buildSmoothSDFMesh,
  buildSparklingRoomTreasure,
  buildStandingLeg,
  evalCartoonKanshanSDF,
  findFaceSurfaceZ,
} from "@/lib/kanshan3d-builder";

export interface KanShanStage3DProps {
  pet: PetState;
  hoardedItems: HoardedItem[];
  activeReaction: { id: TouchReactionId; seq: number } | null;
  isHuntingTreasure: boolean;
  isRecordingNose: boolean;
  isPressingNose: boolean;
  recordingSec: number;
  onTouchZone: (zone: TouchZone) => void;
  onNosePointerDown: () => void;
  onSelectHoardItem: (item: HoardedItem) => void;
  shouldSuppressClick: () => boolean;
}

const TREASURE_SPOTS: [number, number, number][] = [
  [0.64, -1.274, 1.04],
  [0.92, -1.274, 0.56],
  [-0.64, -0.738, -1.20],
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, "rgba(72, 108, 158, 0.34)");
  g.addColorStop(0.55, "rgba(92, 132, 184, 0.14)");
  g.addColorStop(1, "rgba(120, 160, 210, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSnowballRollingTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 256, 256);

  const spots = [
    [42, 68, 16],
    [120, 44, 12],
    [202, 82, 18],
    [68, 154, 15],
    [156, 138, 19],
    [224, 186, 14],
  ];
  spots.forEach(([x, y, r], i) => {
    ctx.fillStyle = i % 2 === 0 ? "rgba(191, 219, 254, 0.55)" : "rgba(224, 242, 254, 0.8)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function KanShanStage3D({
  pet,
  hoardedItems,
  activeReaction,
  isHuntingTreasure,
  isRecordingNose,
  isPressingNose,
  recordingSec,
  onTouchZone,
  onNosePointerDown,
  onSelectHoardItem,
  shouldSuppressClick,
}: KanShanStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const petRef = useRef(pet);
  const hoardRef = useRef(hoardedItems);
  const reactionStateRef = useRef<{ id: TouchReactionId | null; elapsed: number; seq: number }>({
    id: null,
    elapsed: 99,
    seq: 0,
  });
  const huntingRef = useRef(isHuntingTreasure);
  const recRef = useRef(isRecordingNose);
  const pressingRef = useRef(isPressingNose);

  const callbacksRef = useRef({
    onTouchZone,
    onNosePointerDown,
    onSelectHoardItem,
    shouldSuppressClick,
  });

  const springRef = useRef({
    sx: 1,
    sy: 1,
    sz: 1,
    jumpY: 0,
    treasureScale: 1,
    userRotatedTimer: 0,
    headYaw: 0,
    headPitch: 0,
    headRoll: 0,
    earVel: 0,
    earDisp: 0,
    lookX: 0,
    lookY: 0,
  });

  const rotYRef = useRef(0.24);
  const rebuildTreasuresRef = useRef<((items: HoardedItem[]) => void) | null>(null);

  useEffect(() => {
    callbacksRef.current = {
      onTouchZone,
      onNosePointerDown,
      onSelectHoardItem,
      shouldSuppressClick,
    };
  }, [onTouchZone, onNosePointerDown, onSelectHoardItem, shouldSuppressClick]);

  useEffect(() => {
    petRef.current = pet;
  }, [pet]);

  useEffect(() => {
    if (activeReaction && activeReaction.seq !== reactionStateRef.current.seq) {
      reactionStateRef.current = {
        id: activeReaction.id,
        elapsed: 0,
        seq: activeReaction.seq,
      };
      if (
        activeReaction.id === "body_happy_hop" ||
        activeReaction.id === "publish_celebrate"
      ) {
        springRef.current.jumpY = 0.25;
        springRef.current.sx = 0.94;
        springRef.current.sy = 1.08;
        springRef.current.earVel += 0.45;
      } else if (activeReaction.id === "cheek_puff_shy") {
        springRef.current.sx = 1.1;
        springRef.current.sy = 0.94;
        springRef.current.sz = 1.08;
      } else if (activeReaction.id === "feeding_happy") {
        springRef.current.jumpY = 0.16;
        springRef.current.earVel += 0.35;
      } else {
        springRef.current.sx = 1.05;
        springRef.current.sy = 0.95;
        springRef.current.earVel += 0.28;
      }
    }
  }, [activeReaction]);

  useEffect(() => {
    hoardRef.current = hoardedItems;
    springRef.current.treasureScale = 0.05;
    rebuildTreasuresRef.current?.(hoardedItems);
  }, [hoardedItems]);

  useEffect(() => {
    huntingRef.current = isHuntingTreasure;
    if (isHuntingTreasure) {
      springRef.current.jumpY = 0.24;
      springRef.current.earVel += 0.4;
    }
  }, [isHuntingTreasure]);

  useEffect(() => {
    recRef.current = isRecordingNose;
    pressingRef.current = isPressingNose;
  }, [isRecordingNose, isPressingNose]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 420;
    const height = container.clientHeight || 860;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(23, width / height, 0.1, 100);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.16;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.42;

    const syncCameraAndSize = (w: number, h: number) => {
      if (w <= 0 || h <= 0) return;
      const aspect = w / h;
      camera.aspect = aspect;
      const extraZ = aspect < 0.72 ? (0.72 - aspect) * 7.5 : 0;
      camera.position.set(0, 0.18, 7.35 + extraZ);
      camera.lookAt(0, -0.44, 0);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    syncCameraAndSize(width, height);

    container.innerHTML = "";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    // Studio 3-Point + Rim Lighting
    scene.add(new THREE.AmbientLight(0xeef5ff, 0.72));
    scene.add(new THREE.HemisphereLight(0xfffdf8, 0x9ec0eb, 0.85));

    const sunKeyLight = new THREE.DirectionalLight(0xfff8eb, 1.85);
    sunKeyLight.position.set(2.8, 4.8, 4.0);
    sunKeyLight.castShadow = true;
    sunKeyLight.shadow.mapSize.width = 1024;
    sunKeyLight.shadow.mapSize.height = 1024;
    sunKeyLight.shadow.bias = -0.0004;
    sunKeyLight.shadow.radius = 5;
    scene.add(sunKeyLight);

    const skyFillLight = new THREE.DirectionalLight(0xc7e0fe, 0.68);
    skyFillLight.position.set(-3.4, 1.6, 2.4);
    scene.add(skyFillLight);

    const backRimLeft = new THREE.DirectionalLight(0xffffff, 1.65);
    backRimLeft.position.set(-2.2, 3.5, -3.6);
    scene.add(backRimLeft);

    const backRimRight = new THREE.DirectionalLight(0xfff5d6, 1.25);
    backRimRight.position.set(2.4, 2.8, -3.2);
    scene.add(backRimRight);

    // Arctic Room
    const roomGroup = new THREE.Group();
    scene.add(roomGroup);

    const floorMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 8.5, 0.3, 64),
      new THREE.MeshStandardMaterial({
        color: 0xb9d6f6,
        roughness: 0.84,
        metalness: 0.02,
      })
    );
    floorMesh.position.set(0, -1.53, -0.5);
    floorMesh.receiveShadow = true;
    roomGroup.add(floorMesh);

    const iceSheen = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 48),
      new THREE.MeshStandardMaterial({
        color: 0xd9ecfe,
        roughness: 0.68,
        transparent: true,
        opacity: 0.55,
      })
    );
    iceSheen.rotation.x = -Math.PI / 2;
    iceSheen.scale.set(0.85, 1.35, 1);
    iceSheen.position.set(0, -1.378, 1.25);
    roomGroup.add(iceSheen);

    const sofaGroup = new THREE.Group();
    sofaGroup.position.set(-1.26, -1.36, -1.45);
    sofaGroup.rotation.y = 0.36;
    const sofaBlue = new THREE.MeshStandardMaterial({ color: 0xa4c8ee, roughness: 0.9 });
    const sofaFrost = new THREE.MeshStandardMaterial({ color: 0xd2e9ff, roughness: 0.92 });

    const seat = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.95, 0.4, 36), sofaBlue);
    seat.scale.set(1.16, 1, 0.86);
    seat.position.y = 0.2;
    seat.castShadow = true;
    seat.receiveShadow = true;
    sofaGroup.add(seat);

    const cushion = new THREE.Mesh(new THREE.SphereGeometry(0.9, 28, 20), sofaFrost);
    cushion.scale.set(1.12, 0.26, 0.8);
    cushion.position.y = 0.42;
    sofaGroup.add(cushion);

    [-0.64, -0.32, 0, 0.32, 0.64].forEach((ang, idx) => {
      const h = [0.95, 1.2, 1.36, 1.2, 0.95][idx];
      const petal = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.26, h * 0.52, 12, 20),
        idx % 2 === 0 ? sofaBlue : sofaFrost
      );
      petal.position.set(Math.sin(ang) * 0.9, 0.64 + h * 0.15, -0.42 - Math.cos(ang) * 0.16);
      petal.rotation.z = -ang * 0.4;
      petal.rotation.x = -0.12;
      sofaGroup.add(petal);
    });
    roomGroup.add(sofaGroup);

    const pawRug = new THREE.Group();
    pawRug.position.set(0, -1.37, 0.12);
    const rugBlue = new THREE.MeshStandardMaterial({ color: 0x7fb6f3, roughness: 0.92 });
    const rugWhite = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.94 });

    const padB = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.58, 0.075, 48), rugBlue);
    padB.scale.set(1.26, 1, 0.78);
    padB.position.set(0, 0.038, 0.15);
    padB.receiveShadow = true;
    const padW = new THREE.Mesh(new THREE.CylinderGeometry(1.20, 1.24, 0.092, 48), rugWhite);
    padW.scale.set(1.2, 1, 0.74);
    padW.position.set(0, 0.046, 0.17);
    padW.receiveShadow = true;
    pawRug.add(padB, padW);

    [
      { x: -1.64, z: -0.2, r: 0.34 },
      { x: -0.66, z: -0.78, r: 0.12 },
      { x: 0.66, z: -0.78, r: -0.12 },
      { x: 1.64, z: -0.2, r: -0.34 },
    ].forEach((t) => {
      const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.55, 0.072, 28), rugBlue);
      bt.scale.set(1.04, 1, 0.82);
      bt.position.set(t.x, 0.036, t.z);
      bt.rotation.y = t.r;
      bt.receiveShadow = true;
      const wt = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.088, 28), rugWhite);
      wt.position.set(t.x * 0.96, 0.044, t.z * 0.96);
      wt.rotation.y = t.r;
      wt.receiveShadow = true;
      pawRug.add(bt, wt);
    });
    roomGroup.add(pawRug);

    const shadowTex = createContactShadowTexture();
    const kanshanShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.52),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    kanshanShadow.rotation.x = -Math.PI / 2;
    kanshanShadow.position.set(0.14, -1.273, 0.22);
    roomGroup.add(kanshanShadow);

    const ambientSnowShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.52, 0.42),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    ambientSnowShadow.rotation.x = -Math.PI / 2;
    ambientSnowShadow.position.set(-0.50, -1.273, 0.24);
    ambientSnowShadow.visible = false;
    roomGroup.add(ambientSnowShadow);

    // Room Treasures
    const treasuresGroup = new THREE.Group();
    roomGroup.add(treasuresGroup);

    let activePods: ReturnType<typeof buildSparklingRoomTreasure>[] = [];
    let treasureHitMeshes: THREE.Mesh[] = [];

    const rebuildTreasures = (items: HoardedItem[]) => {
      while (treasuresGroup.children.length > 0) {
        treasuresGroup.remove(treasuresGroup.children[0]);
      }
      activePods = [];
      treasureHitMeshes = [];

      items.slice(0, 3).forEach((item, idx) => {
        const pod = buildSparklingRoomTreasure(item.emoji, idx);
        const [tx, ty, tz] = TREASURE_SPOTS[idx] || TREASURE_SPOTS[0];
        pod.root.position.set(tx, ty, tz);
        treasuresGroup.add(pod.root);
        activePods.push(pod);
        treasureHitMeshes.push(pod.hitMesh);
      });
    };

    rebuildTreasuresRef.current = rebuildTreasures;
    rebuildTreasures(hoardRef.current);

    // =========================================================
    // PURE-ATMOSPHERE AMBIENT SNOWBALL & MINI SNOWMAN PROP
    // （刘看山待机时偶尔自己滚雪球、堆雪人玩耍，纯背景氛围，不弹任何框！）
    // =========================================================
    const rugTopY = -1.276;
    const baseSnowR = 0.20;
    const snowRollTex = createSnowballRollingTexture();
    const snowMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: snowRollTex,
      roughness: 0.62,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xe0f2fe),
      emissive: 0xf8fbff,
      emissiveIntensity: 0.08,
    });
    const pupilMat = new THREE.MeshStandardMaterial({
      color: 0x161b24,
      roughness: 0.22,
      metalness: 0.08,
    });

    const ambientSnowGroup = new THREE.Group();
    ambientSnowGroup.visible = false;
    roomGroup.add(ambientSnowGroup);

    const ambientBaseBall = new THREE.Mesh(
      new THREE.SphereGeometry(baseSnowR, 28, 24),
      snowMat
    );
    ambientBaseBall.castShadow = true;
    ambientBaseBall.receiveShadow = true;
    ambientSnowGroup.add(ambientBaseBall);

    const ambientHeadGroup = new THREE.Group();
    ambientHeadGroup.position.set(0, baseSnowR * 1.48, 0);
    ambientHeadGroup.visible = false;
    const ambientHeadBall = new THREE.Mesh(
      new THREE.SphereGeometry(baseSnowR * 0.68, 24, 20),
      snowMat
    );
    ambientHeadBall.castShadow = true;
    ambientHeadGroup.add(ambientHeadBall);
    [-1, 1].forEach((side) => {
      const pebble = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), pupilMat);
      pebble.position.set(side * 0.038, 0.015, baseSnowR * 0.65);
      ambientHeadGroup.add(pebble);
    });
    ambientSnowGroup.add(ambientHeadGroup);

    // =========================================================
    // STANDING LIU KANSHAN
    // =========================================================
    const S = 0.86;
    const baseCharX = 0.14;
    const baseCharY = rugTopY + 0.796 * S;

    const charRoot = new THREE.Group();
    charRoot.position.set(baseCharX, baseCharY, 0.20);
    charRoot.rotation.y = rotYRef.current;
    scene.add(charRoot);

    const kanshanRig = new THREE.Group();
    charRoot.add(kanshanRig);

    const vinylWhiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xfffefb,
      roughness: 0.56,
      metalness: 0.0,
      sheen: 0.55,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color(0xfffbeb),
      clearcoat: 0.14,
      clearcoatRoughness: 0.5,
      emissive: 0xfffdf9,
      emissiveIntensity: 0.14,
    });

    vinylWhiteMat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <dithering_fragment>",
        `
        vec3 nView = normalize(vNormal);
        float ndv = clamp(abs(dot(nView, vec3(0.0, 0.0, 1.0))), 0.0, 1.0);
        float edgeFactor = pow(1.0 - ndv, 2.2);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.76, 0.85, 0.96), edgeFactor * 0.34);
        float topRim = pow(max(0.0, nView.y), 1.6) * edgeFactor;
        gl_FragColor.rgb += vec3(0.16, 0.15, 0.12) * topRim;
        #include <dithering_fragment>
        `
      );
    };

    const charcoalLimbMat = new THREE.MeshPhysicalMaterial({
      color: 0x262c38,
      roughness: 0.44,
      metalness: 0.04,
      clearcoat: 0.18,
      clearcoatRoughness: 0.42,
    });
    const noseCapMat = new THREE.MeshPhysicalMaterial({
      color: 0x202631,
      roughness: 0.34,
      metalness: 0.05,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    });

    const whiteBodyMesh = buildSmoothSDFMesh(76, vinylWhiteMat, evalCartoonKanshanSDF);
    whiteBodyMesh.scale.setScalar(S);
    whiteBodyMesh.castShadow = true;
    whiteBodyMesh.receiveShadow = true;
    kanshanRig.add(whiteBodyMesh);

    const posAttr = whiteBodyMesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const normAttr = whiteBodyMesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
    const restPos = new Float32Array(posAttr.array);
    const restNorm = new Float32Array(normAttr.array);
    const neckPivotY = 0.04;

    const headBone = new THREE.Group();
    headBone.position.set(0, neckPivotY * S, 0);
    kanshanRig.add(headBone);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, -0.27 * S, -0.28 * S);
    const tailBall = new THREE.Mesh(new THREE.SphereGeometry(0.155 * S, 28, 24), vinylWhiteMat);
    tailBall.position.set(0, 0, -0.11 * S);
    tailBall.castShadow = true;
    tailPivot.add(tailBall);
    kanshanRig.add(tailPivot);

    const blackNoseMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 36), noseCapMat);
    blackNoseMesh.scale.set(0.146 * S, 0.142 * S, 0.136 * S);
    blackNoseMesh.position.set(0, (0.318 - neckPivotY) * S, 0.495 * S);
    blackNoseMesh.rotation.x = -0.18;
    blackNoseMesh.castShadow = true;
    blackNoseMesh.name = "nose";
    headBone.add(blackNoseMesh);

    const listenRing = new THREE.Mesh(
      new THREE.RingGeometry(0.175 * S, 0.205 * S, 36),
      new THREE.MeshBasicMaterial({
        color: 0x3b82f6,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    listenRing.position.set(0, (0.318 - neckPivotY) * S, 0.56 * S);
    listenRing.visible = false;
    headBone.add(listenRing);

    const eyeX = 0.186;
    const eyeY = 0.338;
    const eyeZ = findFaceSurfaceZ(eyeX, eyeY);

    const beadEyesGroup = new THREE.Group();
    const createOvalBeadEye = (side: number) => {
      const eyeHolder = new THREE.Group();
      eyeHolder.position.set(side * eyeX * S, (eyeY - neckPivotY) * S, (eyeZ + 0.008) * S);
      eyeHolder.rotation.y = side * 0.38;

      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.026 * S, 20, 20), pupilMat);
      dot.scale.set(0.88, 1.24, 0.74);
      eyeHolder.add(dot);

      const glint = new THREE.Mesh(
        new THREE.SphereGeometry(0.007 * S, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      glint.position.set(-side * 0.006 * S, 0.012 * S, 0.018 * S);
      eyeHolder.add(glint);

      return eyeHolder;
    };
    const leftEye = createOvalBeadEye(-1);
    const rightEye = createOvalBeadEye(1);
    beadEyesGroup.add(leftEye, rightEye);
    headBone.add(beadEyesGroup);

    const happyEyesGroup = new THREE.Group();
    const arcGeo = new THREE.TorusGeometry(0.032 * S, 0.010 * S, 12, 24, Math.PI * 0.85);
    [-1, 1].forEach((side) => {
      const smile = new THREE.Mesh(arcGeo, pupilMat);
      smile.position.set(side * eyeX * S, (eyeY - 0.004 - neckPivotY) * S, (eyeZ + 0.012) * S);
      smile.rotation.set(0.04, side * 0.38, Math.PI * 0.08);
      happyEyesGroup.add(smile);
    });
    happyEyesGroup.visible = false;
    headBone.add(happyEyesGroup);

    const leftArm = buildFourFingeredArm(-1, S, charcoalLimbMat);
    const rightArm = buildFourFingeredArm(1, S, charcoalLimbMat);
    kanshanRig.add(leftArm.root, rightArm.root);

    const leftLeg = buildStandingLeg(-1, S, charcoalLimbMat);
    const rightLeg = buildStandingLeg(1, S, charcoalLimbMat);
    kanshanRig.add(leftLeg.root, rightLeg.root);

    const headOffsetGroup = new THREE.Group();
    headOffsetGroup.position.y = -neckPivotY * S;
    headBone.add(headOffsetGroup);

    const glassesGroup = buildDetailedGlasses(S, eyeY);
    headOffsetGroup.add(glassesGroup);

    const beanieGroup = buildKnittedBeanie(S);
    headOffsetGroup.add(beanieGroup);

    const muffsGroup = buildPlushEarmuffs(S);
    headOffsetGroup.add(muffsGroup);

    const scarfGroup = buildContouredKnittedScarf(S);
    kanshanRig.add(scarfGroup);

    const fishGroup = buildCuteCodfish();
    fishGroup.scale.setScalar(0.76 * S);
    fishGroup.position.set(0.04 * S, -0.02 * S, 0.06 * S);
    fishGroup.rotation.z = -0.35;
    rightArm.wrist.add(fishGroup);

    // =========================================================
    // RAYCASTER (热区互动与 360° 拖拽旋转)
    // =========================================================
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let dragging = false;
    let downX = 0;
    let downY = 0;
    let prevX = 0;
    let pressedNose = false;

    const getHitDetail = (
      cx: number,
      cy: number
    ): { kind: string; zone?: TouchZone } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointer.x = ((cx - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((cy - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const treasureHits = raycaster.intersectObjects(treasureHitMeshes, false);
      if (treasureHits.length > 0) return { kind: treasureHits[0].object.name };

      const noseHits = raycaster.intersectObject(blackNoseMesh, false);
      if (noseHits.length > 0) return { kind: "nose", zone: "nose" };

      const bodyHits = raycaster.intersectObjects(
        [whiteBodyMesh, tailBall, leftArm.root, rightArm.root, leftLeg.root, rightLeg.root],
        true
      );
      if (bodyHits.length > 0) {
        const hit = bodyHits[0];
        if (hit.object === whiteBodyMesh) {
          const localPt = kanshanRig.worldToLocal(hit.point.clone());
          const ly = localPt.y / S;
          if (ly >= 0.35) return { kind: "touch_zone", zone: "crown" };
          if (ly >= 0.08) return { kind: "touch_zone", zone: "cheek" };
          return { kind: "touch_zone", zone: "body" };
        }
        return { kind: "touch_zone", zone: "body" };
      }
      return null;
    };

    const onDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      prevX = e.clientX;
      const hit = getHitDetail(e.clientX, e.clientY);
      if (hit?.kind === "nose") {
        pressedNose = true;
        dragging = false;
        callbacksRef.current.onNosePointerDown();
        return;
      }
      pressedNose = false;
      dragging = true;
    };

    const onMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        springRef.current.lookX = Math.max(-1, Math.min(1, nx));
        springRef.current.lookY = Math.max(-1, Math.min(1, ny));
      }

      const hit = getHitDetail(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit ? "pointer" : dragging ? "grabbing" : "grab";

      if (!dragging || recRef.current || pressingRef.current) return;
      const dx = e.clientX - prevX;
      prevX = e.clientX;
      if (Math.abs(dx) > 0.5) {
        rotYRef.current += dx * 0.012;
        springRef.current.userRotatedTimer = 4.5;
      }
    };

    const onUp = (e: PointerEvent) => {
      if (pressedNose || recRef.current || callbacksRef.current.shouldSuppressClick()) {
        pressedNose = false;
        dragging = false;
        return;
      }

      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moved < 8) {
        const hit = getHitDetail(e.clientX, e.clientY);
        if (hit?.kind.startsWith("hoard_")) {
          const idx = Number(hit.kind.split("_")[1]);
          const item = hoardRef.current[idx];
          if (item) callbacksRef.current.onSelectHoardItem(item);
        } else if (hit?.kind === "touch_zone" && hit.zone && hit.zone !== "nose") {
          callbacksRef.current.onTouchZone(hit.zone);
        }
      }
      dragging = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: cw, height: ch } = entry.contentRect;
        if (cw > 0 && ch > 0) syncCameraAndSize(cw, ch);
      }
    });
    resizeObserver.observe(container);

    // =========================================================
    // ANIMATION LOOP (含纯氛围玩雪、滚雪球、堆雪人 26s 自然循环)
    // =========================================================
    let raf = 0;
    const clock = new THREE.Clock();
    const headQuat = new THREE.Quaternion();
    const headEuler = new THREE.Euler();

    const legL1 = 0.138 * S;
    const legL2 = 0.138 * S;
    const hipLocalY = -0.455 * S;
    const hipLocalZ = -0.005 * S;

    const computeGroundedLegOffsetY = (
      pitch: number,
      hL: number,
      kL: number,
      hR: number,
      kR: number
    ): number => {
      const dropL =
        legL1 * Math.cos(pitch + hL) + legL2 * Math.cos(pitch + hL + kL);
      const dropR =
        legL1 * Math.cos(pitch + hR) + legL2 * Math.cos(pitch + hR + kR);
      const maxLegDrop = Math.max(dropL, dropR);
      const hipDeltaY =
        hipLocalY * (Math.cos(pitch) - 1) - hipLocalZ * Math.sin(pitch);
      return maxLegDrop - (legL1 + legL2) - hipDeltaY;
    };

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;
      const curPet = petRef.current;
      const hunting = huntingRef.current;
      const rec = recRef.current;

      const sp = springRef.current;
      if (sp.userRotatedTimer > 0) sp.userRotatedTimer = Math.max(0, sp.userRotatedTimer - dt);

      const rxn = reactionStateRef.current;
      if (rxn.id) {
        rxn.elapsed += dt;
        const maxDur =
          rxn.id === "feeding_happy" || rxn.id === "publish_celebrate" ? 1.8 : 1.05;
        if (rxn.elapsed > maxDur) {
          rxn.id = null;
        }
      }

      // Treasures float
      sp.treasureScale += (1 - sp.treasureScale) * 0.12;
      treasuresGroup.scale.setScalar(sp.treasureScale);
      activePods.forEach((pod, idx) => {
        const phase = t * 1.75 + idx * 2.1;
        pod.propGroup.position.y = 0.17 + Math.sin(phase) * 0.032;
        pod.propGroup.rotation.y = Math.sin(t * 0.75 + idx) * 0.25;
        const haloPulse = 0.95 + Math.sin(phase) * 0.08;
        pod.haloMesh.scale.set(haloPulse, haloPulse, 1);
        pod.auraMesh.position.y = 0.21 + Math.sin(phase) * 0.02;
        pod.auraMesh.lookAt(camera.position);
        pod.stars.forEach((star, sIdx) => {
          const spPhase = t * 1.85 + idx * 1.4 + sIdx * 1.9;
          star.scale.setScalar(0.72 + Math.sin(spPhase) * 0.2);
          star.rotation.z = Math.sin(t * 0.6 + sIdx) * 0.25;
          star.lookAt(camera.position);
        });
      });

      const eq = curPet.equippedItems || [];
      glassesGroup.visible = eq.includes("thick_glasses");
      scarfGroup.visible = eq.includes("zhihu_scarf");
      beanieGroup.visible = eq.includes("camp_beanie");
      muffsGroup.visible = eq.includes("ear_muffs");
      fishGroup.visible = eq.includes("codfish_plush") || rxn.id === "feeding_happy";

      listenRing.visible = rec;
      if (rec) {
        listenRing.scale.setScalar(1 + Math.sin(t * 9) * 0.12);
      }

      // =========================================================
      // 26 秒纯氛围待机循环：安静呼吸 -> 自己滚雪球 -> 堆小雪人拍拍 -> 伸懒腰
      // （纯氛围演绎，不弹任何框，与左下角待处理雪球无因果关系）
      // =========================================================
      const cycle = t % 26.0;
      const canPlayAmbientSnow =
        !rec && !hunting && !rxn.id && !dragging && sp.userRotatedTimer <= 0;

      const isAmbientSnowWindow = canPlayAmbientSnow && cycle >= 7.5 && cycle < 18.5;
      const isStretching = canPlayAmbientSnow && cycle >= 21.0 && cycle < 23.2;

      let targetCharX = baseCharX;
      let targetCharZ = 0.20;
      let targetBodyYaw = 0.24;
      let rigPitch = 0;
      let bodyOffsetY = 0;
      let bodySwayX = 0;

      let ambHipL = 0;
      let ambKneeL = 0;
      let ambHipR = 0;
      let ambKneeR = 0;
      let ambArmShX = -0.06;
      let ambArmShY = 0;
      let ambArmShZ = 0.21;
      let ambArmElX = -0.26;
      let ambArmElZ = 0;
      let ambPushBob = 0;

      const handClearance = 0.345;

      if (isAmbientSnowWindow) {
        const localT = cycle - 7.5; // 0..11s

        if (localT < 1.4) {
          // 1) 转身向右走位准备玩雪
          ambientSnowGroup.visible = false;
          ambientSnowShadow.visible = false;
          const u = smoothstep(0, 1.4, localT);
          const startR = baseSnowR * 0.28;
          const gatherX = -0.04 + startR + handClearance;
          targetCharX = baseCharX + (gatherX - baseCharX) * u;
          targetBodyYaw = 0.24 + (-1.38 - 0.24) * u;
          rigPitch = 0.22 * u;

          const step = Math.sin(u * Math.PI * 2);
          ambHipL = -0.16 * u - Math.max(0, step) * 0.24;
          ambKneeL = 0.32 * u + Math.max(0, step) * 0.45;
          ambHipR = -0.16 * u - Math.max(0, -step) * 0.24;
          ambKneeR = 0.32 * u + Math.max(0, -step) * 0.45;

          ambArmShX = -0.06 - 1.16 * u;
          ambArmShY = 0.10 * u;
          ambArmShZ = 0.21 + 0.14 * u;
          ambArmElX = -0.26 + 0.10 * u;
          ambArmElZ = 0.26 * u;
        } else if (localT < 3.2) {
          // 2) 蹲下团起小雪球
          ambientSnowGroup.visible = true;
          ambientHeadGroup.visible = false;
          ambientSnowShadow.visible = true;
          const u = smoothstep(1.4, 3.2, localT);
          const sc = 0.28 + u * 0.22;
          const rSnow = baseSnowR * sc;
          const sx = -0.04;

          ambientSnowGroup.scale.setScalar(sc);
          ambientSnowGroup.position.set(sx, rugTopY + rSnow, 0.24);
          ambientBaseBall.rotation.set(0, 0, u * 0.9);
          ambientSnowShadow.position.set(sx, -1.273, 0.24);
          ambientSnowShadow.scale.setScalar(sc);

          targetCharX = sx + rSnow + handClearance;
          targetBodyYaw = -1.38;

          const sq = Math.sin(u * Math.PI * 0.6 + 0.4);
          rigPitch = 0.26 * sq;
          ambHipL = -0.72 * sq;
          ambKneeL = 1.38 * sq;
          ambHipR = -0.72 * sq;
          ambKneeR = 1.38 * sq;

          ambPushBob = Math.sin(t * 14) * 0.06;
          ambArmShX = -1.16;
          ambArmShY = 0.10;
          ambArmShZ = 0.35;
          ambArmElX = -0.16;
          ambArmElZ = 0.26;
        } else if (localT < 6.4) {
          // 3) 自己推着雪球往左滚大
          ambientSnowGroup.visible = true;
          ambientHeadGroup.visible = false;
          ambientSnowShadow.visible = true;
          const u = smoothstep(3.2, 6.4, localT);
          const sc = 0.50 + u * 0.50;
          const rSnow = baseSnowR * sc;
          const sx = -0.04 - u * 0.48; // 滚至 -0.52

          ambientSnowGroup.scale.setScalar(sc);
          ambientSnowGroup.position.set(sx, rugTopY + rSnow, 0.24);
          ambientBaseBall.rotation.z = 0.9 + u * Math.PI * 3.6;
          ambientSnowShadow.position.set(sx, -1.273, 0.24);
          ambientSnowShadow.scale.setScalar(sc);

          targetCharX = sx + rSnow + handClearance;
          targetBodyYaw = -1.38;
          rigPitch = 0.22;

          const walk = Math.sin(u * Math.PI * 5);
          ambHipL = -0.24 - Math.max(0, walk) * 0.34;
          ambKneeL = 0.46 + Math.max(0, walk) * 0.56;
          ambHipR = -0.24 - Math.max(0, -walk) * 0.34;
          ambKneeR = 0.46 + Math.max(0, -walk) * 0.56;

          ambPushBob = walk * 0.05;
          ambArmShX = -1.18 + u * 0.12;
          ambArmShY = 0.10;
          ambArmShZ = 0.34;
          ambArmElX = -0.16;
          ambArmElZ = 0.26;
        } else if (localT < 9.4) {
          // 4) 堆成可爱小雪人，站直开心地拍拍雪人脑袋
          ambientSnowGroup.visible = true;
          ambientHeadGroup.visible = true;
          ambientSnowShadow.visible = true;
          const u = smoothstep(6.4, 7.2, localT);
          const sx = -0.52;
          ambientSnowGroup.scale.setScalar(1.0);
          ambientSnowGroup.position.set(sx, rugTopY + baseSnowR, 0.24);
          ambientBaseBall.rotation.z = 0;
          ambientHeadGroup.scale.setScalar(u);
          ambientSnowShadow.position.set(sx, -1.273, 0.24);
          ambientSnowShadow.scale.setScalar(1.0);

          const standBackU = smoothstep(6.4, 7.4, localT);
          const endPushX = sx + baseSnowR + handClearance;
          targetCharX = endPushX + (baseCharX - endPushX) * standBackU;
          targetBodyYaw = -1.38 + (-0.28 - -1.38) * standBackU;
          rigPitch = 0.22 * (1 - standBackU);

          ambPushBob = Math.sin(t * 8) * 0.08;
          ambArmShX = -0.52;
          ambArmShY = 0.06;
          ambArmShZ = 0.32;
          ambArmElX = -0.35;
          ambArmElZ = 0.18;
        } else {
          // 5) 氛围小雪人轻柔融回雪毯，刘看山悠闲转回正面待机
          const fadeU = 1 - smoothstep(9.4, 11.0, localT);
          ambientSnowGroup.visible = fadeU > 0.04;
          ambientHeadGroup.visible = fadeU > 0.04;
          ambientSnowShadow.visible = fadeU > 0.04;
          ambientSnowGroup.scale.setScalar(Math.max(0.01, fadeU));
          ambientSnowGroup.position.set(-0.52, rugTopY + baseSnowR * fadeU, 0.24);
          ambientSnowShadow.scale.setScalar(fadeU);

          const backU = smoothstep(9.4, 11.0, localT);
          targetCharX = baseCharX;
          targetBodyYaw = -0.28 + (0.24 - -0.28) * backU;
          ambArmShX = -0.52 * (1 - backU) + -0.06 * backU;
          ambArmShZ = 0.32 * (1 - backU) + 0.21 * backU;
          ambArmElX = -0.35 * (1 - backU) + -0.26 * backU;
        }

        bodyOffsetY = computeGroundedLegOffsetY(
          rigPitch,
          ambHipL,
          ambKneeL,
          ambHipR,
          ambKneeR
        );
      } else {
        ambientSnowGroup.visible = false;
        ambientSnowShadow.visible = false;
      }

      // =========================================================
      // HEAD, EYES & REACTIONS
      // =========================================================
      const gazeYaw = sp.lookX * 0.18;
      const gazePitch = sp.lookY * 0.10;

      let targetHeadYaw = Math.sin(t * 0.9) * 0.12 + gazeYaw;
      let targetHeadPitch = Math.sin(t * 1.2) * 0.04 - 0.02 + gazePitch;
      let targetHeadRoll = Math.sin(t * 0.75) * 0.045;

      if (rec) {
        targetBodyYaw = 0.12;
        targetHeadYaw = gazeYaw * 0.4;
        targetHeadPitch = -0.10;
        targetHeadRoll = 0.15;
      } else if (isAmbientSnowWindow) {
        targetHeadYaw = 0.08;
        targetHeadPitch = 0.16;
        targetHeadRoll = 0;
      } else if (rxn.id === "crown_nuzzle") {
        targetHeadYaw = Math.sin(rxn.elapsed * 12) * 0.22;
        targetHeadPitch = -0.12;
        targetHeadRoll = Math.sin(rxn.elapsed * 6) * 0.18;
      } else if (rxn.id === "crown_nod" || rxn.id === "publish_celebrate") {
        targetHeadPitch = Math.sin(rxn.elapsed * 16) * 0.24;
        targetHeadYaw = Math.sin(rxn.elapsed * 8) * 0.18;
      } else if (rxn.id === "cheek_tilt_squint") {
        targetHeadRoll = 0.36;
        targetHeadYaw = -0.14;
      } else if (rxn.id === "cheek_puff_shy") {
        targetCharZ = 0.10;
        targetHeadPitch = 0.15;
        targetHeadYaw = 0.22;
      } else if (rxn.id === "body_fluff_shake") {
        bodySwayX = Math.sin(rxn.elapsed * 36) * 0.055;
        targetBodyYaw = 0.24 + Math.sin(rxn.elapsed * 32) * 0.22;
        targetHeadRoll = Math.sin(rxn.elapsed * 32) * 0.16;
      } else if (rxn.id === "feeding_happy") {
        targetHeadPitch = Math.abs(Math.sin(rxn.elapsed * 14)) * 0.20 - 0.06;
        targetHeadYaw = 0.16;
      } else if (isStretching) {
        targetHeadPitch = -0.18;
        targetHeadRoll = 0.06;
      }

      if (isAmbientSnowWindow) {
        rotYRef.current = targetBodyYaw;
      } else if (!dragging && sp.userRotatedTimer <= 0) {
        const diff =
          ((targetBodyYaw - rotYRef.current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        rotYRef.current += diff * (rxn.id === "body_fluff_shake" ? 0.18 : 0.05);
      }

      const prevHeadYaw = sp.headYaw;
      sp.headYaw += (targetHeadYaw - sp.headYaw) * 0.12;
      sp.headPitch += (targetHeadPitch - sp.headPitch) * 0.12;
      sp.headRoll += (targetHeadRoll - sp.headRoll) * 0.12;

      const headTurnImpulse = (sp.headYaw - prevHeadYaw) * 2.5;
      sp.earVel += (-sp.earDisp * 28.0 - sp.earVel * 5.2 + headTurnImpulse) * dt;
      sp.earDisp += sp.earVel * dt;

      headEuler.set(sp.headPitch, sp.headYaw, sp.headRoll, "YXZ");
      headQuat.setFromEuler(headEuler);
      headBone.quaternion.copy(headQuat);

      // Soft-Skin Neck Deformation
      const pArr = posAttr.array as Float32Array;
      const nArr = normAttr.array as Float32Array;
      const vCount = posAttr.count;
      const qx = headQuat.x;
      const qy = headQuat.y;
      const qz = headQuat.z;
      const qw = headQuat.w;

      for (let i = 0; i < vCount; i++) {
        const i3 = i * 3;
        const rx = restPos[i3];
        const ry = restPos[i3 + 1];
        const rz = restPos[i3 + 2];

        const wNeck = smoothstep(-0.08, 0.16, ry);
        if (wNeck <= 0.0001) {
          pArr[i3] = rx;
          pArr[i3 + 1] = ry;
          pArr[i3 + 2] = rz;
          nArr[i3] = restNorm[i3];
          nArr[i3 + 1] = restNorm[i3 + 1];
          nArr[i3 + 2] = restNorm[i3 + 2];
          continue;
        }

        const bx = qx * wNeck;
        const by = qy * wNeck;
        const bz = qz * wNeck;
        const bw = 1.0 + (qw - 1.0) * wNeck;
        const invLen = 1.0 / Math.hypot(bx, by, bz, bw);
        const uqx = bx * invLen;
        const uqy = by * invLen;
        const uqz = bz * invLen;
        const uqw = bw * invLen;

        const py = ry - neckPivotY;
        const tx = 2 * (uqy * rz - uqz * py);
        const ty = 2 * (uqz * rx - uqx * rz);
        const tz = 2 * (uqx * py - uqy * rx);

        let dx = rx + uqw * tx + (uqy * tz - uqz * ty);
        const dy = py + uqw * ty + (uqz * tx - uqx * tz) + neckPivotY;
        let dz = rz + uqw * tz + (uqx * ty - uqy * tx);

        if (ry > 0.44) {
          const wEar = smoothstep(0.44, 0.68, ry);
          dx -= sp.earDisp * wEar * 0.16;
          dz -= Math.abs(sp.earDisp) * wEar * 0.08;
        }

        pArr[i3] = dx;
        pArr[i3 + 1] = dy;
        pArr[i3 + 2] = dz;

        const nx0 = restNorm[i3];
        const ny0 = restNorm[i3 + 1];
        const nz0 = restNorm[i3 + 2];
        const ntx = 2 * (uqy * nz0 - uqz * ny0);
        const nty = 2 * (uqz * nx0 - uqx * nz0);
        const ntz = 2 * (uqx * ny0 - uqy * nx0);
        nArr[i3] = nx0 + uqw * ntx + (uqy * ntz - uqz * nty);
        nArr[i3 + 1] = ny0 + uqw * nty + (uqz * ntx - uqx * ntz);
        nArr[i3 + 2] = nz0 + uqw * ntz + (uqx * nty - uqy * ntx);
      }
      posAttr.needsUpdate = true;
      normAttr.needsUpdate = true;

      // Eyes
      const showHappyArcs =
        hunting ||
        isStretching ||
        (isAmbientSnowWindow && cycle - 7.5 >= 6.4) ||
        rxn.id === "crown_nuzzle" ||
        rxn.id === "crown_nod" ||
        rxn.id === "body_happy_hop" ||
        rxn.id === "feeding_happy" ||
        rxn.id === "publish_celebrate";

      happyEyesGroup.visible = showHappyArcs;
      beadEyesGroup.visible = !showHappyArcs;

      if (!showHappyArcs) {
        if (rxn.id === "cheek_tilt_squint") {
          leftEye.scale.y = 0.25;
          rightEye.scale.y = 0.25;
        } else if (rxn.id === "nose_wrinkle_blink") {
          const blinkWave = Math.sin(rxn.elapsed * 18) > 0 ? 0.12 : 1.0;
          leftEye.scale.y = blinkWave;
          rightEye.scale.y = blinkWave;
        } else if (rec) {
          leftEye.scale.y = 1.12;
          rightEye.scale.y = 1.12;
        } else {
          const bc = t % 3.8;
          const blink = bc > 3.45 && bc < 3.60;
          leftEye.scale.y = blink ? 0.12 : 1.0;
          rightEye.scale.y = blink ? 0.12 : 1.0;
        }
      }

      let noseScale = 1.0 + Math.max(0, Math.sin(t * 3.0)) * 0.016;
      if (rec) {
        noseScale = 0.94 + Math.sin(t * 10) * 0.04;
      } else if (rxn.id === "nose_wrinkle_blink") {
        noseScale = 1.0 + Math.sin(rxn.elapsed * 26) * 0.14;
      }
      blackNoseMesh.scale.set(
        0.146 * S * noseScale,
        0.142 * S * noseScale,
        0.136 * S * noseScale
      );

      // Limbs
      const breatheSwing = Math.sin(t * 2.2);

      if (isAmbientSnowWindow) {
        leftArm.shoulder.rotation.set(
          ambArmShX + ambPushBob,
          -ambArmShY,
          -ambArmShZ
        );
        leftArm.elbow.rotation.set(ambArmElX, 0, ambArmElZ);
        leftArm.wrist.rotation.set(0.22, 0, 0.08);

        rightArm.shoulder.rotation.set(
          ambArmShX - ambPushBob,
          ambArmShY,
          ambArmShZ
        );
        rightArm.elbow.rotation.set(ambArmElX, 0, -ambArmElZ);
        rightArm.wrist.rotation.set(0.22, 0, -0.08);

        leftLeg.hip.rotation.x = ambHipL;
        leftLeg.knee.rotation.x = ambKneeL;
        leftLeg.ankle.rotation.x = -(rigPitch + ambHipL + ambKneeL);

        rightLeg.hip.rotation.x = ambHipR;
        rightLeg.knee.rotation.x = ambKneeR;
        rightLeg.ankle.rotation.x = -(rigPitch + ambHipR + ambKneeR);
      } else if (rxn.id === "feeding_happy") {
        leftArm.shoulder.rotation.set(-0.25, 0, -0.55 + Math.sin(t * 12) * 0.15);
        leftArm.elbow.rotation.set(-0.4, 0, 0);
        rightArm.shoulder.rotation.set(-1.18, -0.35, 0.15);
        rightArm.elbow.rotation.set(-0.92 + Math.sin(rxn.elapsed * 14) * 0.12, 0, 0);
      } else if (
        hunting ||
        rxn.id === "body_happy_hop" ||
        rxn.id === "publish_celebrate"
      ) {
        const rWave = Math.sin(t * 14);
        leftArm.shoulder.rotation.set(-0.35, 0, -1.55 + rWave * 0.25);
        leftArm.elbow.rotation.set(-0.4, 0, -0.2);
        rightArm.shoulder.rotation.set(-0.35, 0, 1.55 - rWave * 0.25);
        rightArm.elbow.rotation.set(-0.4, 0, 0.2);
      } else if (isStretching) {
        const st = Math.sin(((cycle - 21.0) / 2.2) * Math.PI);
        leftArm.shoulder.rotation.set(-0.25 * st, 0, -0.21 - st * 1.85);
        leftArm.elbow.rotation.set(-0.26 * (1 - st), 0, 0);
        rightArm.shoulder.rotation.set(-0.25 * st, 0, 0.21 + st * 1.85);
        rightArm.elbow.rotation.set(-0.26 * (1 - st), 0, 0);
        bodyOffsetY = st * 0.04;
      } else {
        leftArm.shoulder.rotation.x += (-0.06 + breatheSwing * 0.04 - leftArm.shoulder.rotation.x) * 0.15;
        leftArm.shoulder.rotation.y += (0 - leftArm.shoulder.rotation.y) * 0.15;
        leftArm.shoulder.rotation.z += (-0.21 - breatheSwing * 0.025 - leftArm.shoulder.rotation.z) * 0.15;
        leftArm.elbow.rotation.x += (-0.26 - leftArm.elbow.rotation.x) * 0.15;
        leftArm.elbow.rotation.z += (0 - leftArm.elbow.rotation.z) * 0.15;
        leftArm.wrist.rotation.set(0, 0, 0.1);

        const cheekWave = rxn.id === "cheek_tilt_squint" ? 0.55 : 0;
        rightArm.shoulder.rotation.x += (-0.06 - cheekWave - breatheSwing * 0.04 - rightArm.shoulder.rotation.x) * 0.15;
        rightArm.shoulder.rotation.y += (0 - rightArm.shoulder.rotation.y) * 0.15;
        rightArm.shoulder.rotation.z += (0.21 + cheekWave * 0.5 + breatheSwing * 0.025 - rightArm.shoulder.rotation.z) * 0.15;
        rightArm.elbow.rotation.x += (-0.26 - cheekWave * 0.6 - rightArm.elbow.rotation.x) * 0.15;
        rightArm.elbow.rotation.z += (0 - rightArm.elbow.rotation.z) * 0.15;
        rightArm.wrist.rotation.set(0, 0, -0.1);

        const microFlex = (Math.sin(t * 2.2) + 1) * 0.045;
        leftLeg.hip.rotation.x += (-microFlex * 0.5 - leftLeg.hip.rotation.x) * 0.14;
        leftLeg.knee.rotation.x += (microFlex - leftLeg.knee.rotation.x) * 0.14;
        leftLeg.ankle.rotation.x += (-microFlex * 0.5 - leftLeg.ankle.rotation.x) * 0.14;

        rightLeg.hip.rotation.x += (-microFlex * 0.5 - rightLeg.hip.rotation.x) * 0.14;
        rightLeg.knee.rotation.x += (microFlex - rightLeg.knee.rotation.x) * 0.14;
        rightLeg.ankle.rotation.x += (-microFlex * 0.5 - rightLeg.ankle.rotation.x) * 0.14;

        bodyOffsetY += -microFlex * 0.018;
        if (!rxn.id) bodySwayX = Math.sin(t * 1.1) * 0.012;
      }

      const tailFast =
        hunting ||
        rxn.id === "feeding_happy" ||
        rxn.id === "publish_celebrate" ||
        rxn.id === "crown_nuzzle" ||
        rxn.id === "crown_nod" ||
        rxn.id === "body_fluff_shake";
      tailPivot.rotation.y = Math.sin(t * (tailFast ? 12 : 3.2)) * (tailFast ? 0.30 : 0.14);
      tailPivot.rotation.x = Math.cos(t * 2.0) * 0.06;

      sp.sx += (1 - sp.sx) * 0.14;
      sp.sy += (1 - sp.sy) * 0.14;
      sp.sz += (1 - sp.sz) * 0.14;
      sp.jumpY += (0 - sp.jumpY) * 0.14;

      const breath = Math.sin(t * 2.2) * 0.013;
      kanshanRig.scale.set(sp.sx + breath * 0.4, sp.sy - breath * 0.25, sp.sz + breath * 0.4);
      kanshanRig.rotation.z = bodySwayX * 0.85;
      kanshanRig.rotation.x = rigPitch;

      if (isAmbientSnowWindow) {
        charRoot.position.x = targetCharX;
        charRoot.position.z = targetCharZ;
        charRoot.rotation.y = targetBodyYaw;
      } else {
        charRoot.position.x += (targetCharX + bodySwayX - charRoot.position.x) * 0.18;
        charRoot.position.z += (targetCharZ - charRoot.position.z) * 0.18;
        charRoot.rotation.y += (rotYRef.current - charRoot.rotation.y) * 0.12;
      }
      charRoot.position.y = baseCharY + sp.jumpY + bodyOffsetY;

      kanshanShadow.position.x = charRoot.position.x;
      kanshanShadow.position.z = charRoot.position.z + 0.02;
      const shadowScale = Math.max(0.72, 1 - (sp.jumpY + Math.max(0, bodyOffsetY)) * 1.4);
      kanshanShadow.scale.setScalar(shadowScale);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(raf);
      dom.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      resizeObserver.disconnect();
      whiteBodyMesh.geometry.dispose();
      snowRollTex.dispose();
      envTex.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative w-full h-full select-none">
      <div ref={mountRef} className="w-full h-full" />

      {(isRecordingNose || isPressingNose) && (
        <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-[31%] z-20">
          {isRecordingNose ? (
            <div className="px-3 py-1 rounded-full bg-[#2563eb]/92 text-white text-[11.5px] font-bold shadow-md flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#fca5a5] animate-ping" />
              <span>聆听中 {recordingSec}s · 松开结束</span>
            </div>
          ) : (
            <div className="px-2.5 py-1 rounded-full bg-[#3b82f6]/90 text-white text-[11px] font-bold shadow-xs whitespace-nowrap">
              继续按住开始录音…
            </div>
          )}
        </div>
      )}
    </div>
  );
}
