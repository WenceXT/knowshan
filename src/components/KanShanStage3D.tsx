"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  HoardedItem,
  PetState,
  QuestionSnowball,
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
  activeSnowball: QuestionSnowball | null;
  isRollingSnowball: boolean;
  rollProgress: number; // 0..1
  activeReaction: { id: TouchReactionId; seq: number } | null;
  isHuntingTreasure: boolean;
  isRecordingNose: boolean;
  isPressingNose: boolean;
  recordingSec: number;
  onTouchZone: (zone: TouchZone) => void;
  onNosePointerDown: () => void;
  onTapSnowballAction: () => void;
  onSelectHoardItem: (item: HoardedItem) => void;
  shouldSuppressClick: () => boolean;
}

const TREASURE_SPOTS: [number, number, number][] = [
  [0.62, -1.274, 1.06],
  [0.92, -1.274, 0.58],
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

/**
 * 带有冰蓝色雪花纹理斑点的雪球贴图，确保球体滚动旋转时肉眼清晰可见
 */
function createSnowballRollingTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 256, 256);

  const spots = [
    [42, 68, 18],
    [120, 44, 14],
    [202, 82, 20],
    [68, 154, 16],
    [156, 138, 22],
    [224, 186, 15],
    [98, 216, 19],
    [34, 210, 13],
  ];
  spots.forEach(([x, y, r], i) => {
    ctx.fillStyle = i % 2 === 0 ? "rgba(191, 219, 254, 0.62)" : "rgba(224, 242, 254, 0.85)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  // 柔和雪纹条带辅助识别滚动方向
  ctx.strokeStyle = "rgba(186, 216, 248, 0.45)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.bezierCurveTo(80, 96, 176, 160, 256, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function KanShanStage3D({
  pet,
  hoardedItems,
  activeSnowball,
  isRollingSnowball,
  rollProgress,
  activeReaction,
  isHuntingTreasure,
  isRecordingNose,
  isPressingNose,
  recordingSec,
  onTouchZone,
  onNosePointerDown,
  onTapSnowballAction,
  onSelectHoardItem,
  shouldSuppressClick,
}: KanShanStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const petRef = useRef(pet);
  const hoardRef = useRef(hoardedItems);
  const activeSnowballRef = useRef(activeSnowball);
  const rollingRef = useRef({ active: isRollingSnowball, progress: rollProgress });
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
    onTapSnowballAction,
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

  const rotYRef = useRef(0.28);
  const rebuildTreasuresRef = useRef<((items: HoardedItem[]) => void) | null>(null);

  useEffect(() => {
    callbacksRef.current = {
      onTouchZone,
      onNosePointerDown,
      onTapSnowballAction,
      onSelectHoardItem,
      shouldSuppressClick,
    };
  }, [
    onTouchZone,
    onNosePointerDown,
    onTapSnowballAction,
    onSelectHoardItem,
    shouldSuppressClick,
  ]);

  useEffect(() => {
    petRef.current = pet;
  }, [pet]);

  useEffect(() => {
    activeSnowballRef.current = activeSnowball;
  }, [activeSnowball]);

  useEffect(() => {
    rollingRef.current = { active: isRollingSnowball, progress: rollProgress };
  }, [isRollingSnowball, rollProgress]);

  useEffect(() => {
    if (activeReaction && activeReaction.seq !== reactionStateRef.current.seq) {
      reactionStateRef.current = {
        id: activeReaction.id,
        elapsed: 0,
        seq: activeReaction.seq,
      };
      if (activeReaction.id === "body_happy_hop") {
        springRef.current.jumpY = 0.24;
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

    // Arctic Room Environment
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

    // Sofa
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

    // Paw Rug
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
    kanshanShadow.position.set(0.11, -1.273, 0.22);
    roomGroup.add(kanshanShadow);

    const snowShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.50),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    snowShadow.rotation.x = -Math.PI / 2;
    snowShadow.position.set(-0.58, -1.273, 0.28);
    snowShadow.visible = false;
    roomGroup.add(snowShadow);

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
    // ROLLING & GROWING QUESTION SNOWBALL (Hidden when no saved voice record!)
    // =========================================================
    const rugTopY = -1.276;
    const baseSnowRadius = 0.24;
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

    const snowBallGroup = new THREE.Group();
    snowBallGroup.position.set(-0.66, rugTopY + baseSnowRadius * 1.04, 0.24);
    snowBallGroup.visible = false;
    roomGroup.add(snowBallGroup);

    const snowSphere = new THREE.Mesh(new THREE.SphereGeometry(baseSnowRadius, 32, 28), snowMat);
    snowSphere.castShadow = true;
    snowSphere.receiveShadow = true;
    snowSphere.name = "snowman";
    snowBallGroup.add(snowSphere);

    // 贴合球面外沿的浅雪块凸起（严格控制在球半径之内，清晰表现滚动且绝不产生隐形外刺）
    const fleckMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.7 });
    [
      [0.142, 0.105, 0.105],
      [-0.135, 0.10, 0.122],
      [0.045, -0.152, 0.132],
      [-0.108, -0.098, -0.142],
    ].forEach(([fx, fy, fz]) => {
      const fleck = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), fleckMat);
      fleck.position.set(fx, fy, fz);
      fleck.name = "snowman";
      snowBallGroup.add(fleck);
    });

    // =========================================================
    // STANDING LIU KANSHAN
    // =========================================================
    const S = 0.86;
    const baseCharX = 0.12;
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
    const pupilMat = new THREE.MeshStandardMaterial({
      color: 0x161b24,
      roughness: 0.22,
      metalness: 0.08,
    });

    const whiteBodyMesh = buildSmoothSDFMesh(76, vinylWhiteMat, evalCartoonKanshanSDF);
    whiteBodyMesh.scale.setScalar(S);
    whiteBodyMesh.castShadow = true;
    whiteBodyMesh.receiveShadow = true;
    whiteBodyMesh.name = "kanshan_sdf";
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
    tailBall.name = "body_part";
    tailPivot.add(tailBall);
    kanshanRig.add(tailPivot);

    // Black Nose Hotspot
    const blackNoseMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 36), noseCapMat);
    blackNoseMesh.scale.set(0.146 * S, 0.142 * S, 0.136 * S);
    blackNoseMesh.position.set(0, (0.318 - neckPivotY) * S, 0.495 * S);
    blackNoseMesh.rotation.x = -0.18;
    blackNoseMesh.castShadow = true;
    blackNoseMesh.name = "nose";
    headBone.add(blackNoseMesh);

    // Listening Ring around Nose during active voice capture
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

    // Accessories & Codfish Prop (shown when equipped OR during feeding animation!)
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
    // 4-HOTSPOT RAYCASTER (头顶 crown / 脸颊 cheek / 身体 body / 鼻子 nose)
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

      if (snowBallGroup.visible) {
        const snowHits = raycaster.intersectObject(snowBallGroup, true);
        if (snowHits.length > 0) return { kind: "snowman" };
      }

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
      // 若刚从鼻子按压/长按松开，由共享录音器处理结束或短按，此处绝不补触发身体/脸部触摸！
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
        } else if (hit?.kind === "snowman") {
          callbacksRef.current.onTapSnowballAction();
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
    // ANIMATION LOOP
    // =========================================================
    let raf = 0;
    const clock = new THREE.Clock();
    const headQuat = new THREE.Quaternion();
    const headEuler = new THREE.Euler();

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;
      const curPet = petRef.current;
      const curSnow = activeSnowballRef.current;
      const rollState = rollingRef.current;
      const hunting = huntingRef.current;
      const rec = recRef.current;

      const sp = springRef.current;
      if (sp.userRotatedTimer > 0) sp.userRotatedTimer = Math.max(0, sp.userRotatedTimer - dt);

      const rxn = reactionStateRef.current;
      if (rxn.id) {
        rxn.elapsed += dt;
        const maxDur = rxn.id === "feeding_happy" ? 1.8 : 1.05;
        if (rxn.elapsed > maxDur) {
          rxn.id = null;
        }
      }

      // Room treasures gentle float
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
      // 喂食动画期间即使未装备挂件也在手心展示银鳕鱼
      fishGroup.visible = eq.includes("codfish_plush") || rxn.id === "feeding_happy";

      // Listening ring animation
      listenRing.visible = rec;
      if (rec) {
        const pulse = 1 + Math.sin(t * 9) * 0.12;
        listenRing.scale.setScalar(pulse);
      }

      // =========================================================
      // SNOWBALL VISIBILITY & ZERO-CLIPPING 4-PHASE ROLL CHOREOGRAPHY
      // =========================================================
      let targetCharX = baseCharX;
      let targetCharZ = 0.20;
      let targetBodyYaw = 0.24;
      let rigPitch = 0;
      let bodyOffsetY = 0;
      let bodySwayX = 0;

      // 精确双骨骼下肢正向运动学：保证深蹲与迈步时最低支撑脚靴底 100% 贴合地毯表面，绝不陷入地板穿模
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

      let rollHipL = 0;
      let rollKneeL = 0;
      let rollHipR = 0;
      let rollKneeR = 0;
      let rollArmShX = -0.06;
      let rollArmShY = 0;
      let rollArmShZ = 0.21;
      let rollArmElX = -0.26;
      let rollArmElZ = 0;
      let rollPushBob = 0;

      // 普通无素材待机：眨眼 + 呼吸 + 周期性伸懒腰
      const idleCycle = t % 12.0;
      const isStretching =
        !curSnow &&
        !rollState.active &&
        !rec &&
        !hunting &&
        !rxn.id &&
        idleCycle > 7.2 &&
        idleCycle < 9.4;

      const handClearance = 0.338; // 双臂前伸越过胸口，四指手掌刚好贴在雪球表面推球，肚皮保持约 5cm 安全间距

      if (!curSnow) {
        snowBallGroup.visible = false;
        snowShadow.visible = false;
      } else if (rollState.active) {
        const p = Math.max(0, Math.min(1, rollState.progress));

        if (p < 0.18) {
          // 阶段 A（0.00 -> 0.18）：先转身向右走位腾出空间，此时雪球未生成，彻底避免横穿踩球
          snowBallGroup.visible = false;
          snowShadow.visible = false;
          const u = smoothstep(0, 0.18, p);
          const gatherStartR = baseSnowRadius * 0.22;
          const gatherCharX = -0.02 + gatherStartR + handClearance;

          targetCharX = baseCharX + (gatherCharX - baseCharX) * u;
          targetBodyYaw = 0.24 + (-1.38 - 0.24) * u;
          rigPitch = 0.22 * u;

          const step = Math.sin(u * Math.PI * 2);
          const liftL = Math.max(0, step);
          const liftR = Math.max(0, -step);
          rollHipL = -0.18 * u - liftL * 0.26;
          rollKneeL = 0.34 * u + liftL * 0.48;
          rollHipR = -0.18 * u - liftR * 0.26;
          rollKneeR = 0.34 * u + liftR * 0.48;

          // 双臂从身体外侧向前伸出（经过较窄的上胸区域，绝不切过下腹白肚皮）
          rollArmShX = -0.06 - 1.24 * u;
          rollArmShY = 0.10 * u;
          rollArmShZ = 0.21 + 0.14 * u;
          rollArmElX = -0.26 + 0.08 * u;
          rollArmElZ = 0.26 * u;
        } else if (p < 0.38) {
          // 阶段 B（0.18 -> 0.38）：蹲下俯身聚雪，靴底严格贴地，双手前伸贴住小雪球拍雪
          snowBallGroup.visible = true;
          snowShadow.visible = true;
          const u = smoothstep(0.18, 0.38, p);
          const sc = 0.22 + u * 0.20;
          const rSnow = baseSnowRadius * sc;
          const sx = -0.02;

          snowBallGroup.scale.setScalar(sc);
          snowBallGroup.position.set(sx, rugTopY + rSnow, 0.24);
          snowBallGroup.rotation.set(0, 0, u * 0.85);
          snowShadow.position.set(sx, -1.273, 0.24);
          snowShadow.scale.setScalar(sc * 0.95);

          targetCharX = sx + rSnow + handClearance;
          targetBodyYaw = -1.38;

          const sq = Math.sin(u * Math.PI * 0.6 + 0.4);
          rigPitch = 0.28 * sq;
          rollHipL = -0.78 * sq;
          rollKneeL = 1.48 * sq;
          rollHipR = -0.78 * sq;
          rollKneeR = 1.48 * sq;

          rollPushBob = Math.sin(p * 48) * 0.07;
          rollArmShX = -1.18;
          rollArmShY = 0.10;
          rollArmShZ = 0.35;
          rollArmElX = -0.16;
          rollArmElZ = 0.28;
        } else if (p < 0.86) {
          // 阶段 C（0.38 -> 0.86）：双手前伸贴合球面往左推球滚动并明显变大
          snowBallGroup.visible = true;
          snowShadow.visible = true;
          const u = smoothstep(0.38, 0.86, p);
          const sc = 0.42 + u * 0.62; // 从 0.42 滚大至 1.04
          const rSnow = baseSnowRadius * sc;
          const sx = -0.02 - u * 0.64; // 从 -0.02 滚至 -0.66

          snowBallGroup.scale.setScalar(sc);
          snowBallGroup.position.set(sx, rugTopY + rSnow, 0.24);
          snowBallGroup.rotation.z = 0.85 + u * Math.PI * 4.2;
          snowBallGroup.rotation.x = Math.sin(u * 8) * 0.08;
          snowShadow.position.set(sx, -1.273, 0.24);
          snowShadow.scale.setScalar(sc);

          targetCharX = sx + rSnow + handClearance;
          targetBodyYaw = -1.38;
          rigPitch = 0.24;

          const walk = Math.sin(u * Math.PI * 6);
          const liftL = Math.max(0, walk);
          const liftR = Math.max(0, -walk);
          rollHipL = -0.26 - liftL * 0.36;
          rollKneeL = 0.48 + liftL * 0.60;
          rollHipR = -0.26 - liftR * 0.36;
          rollKneeR = 0.48 + liftR * 0.60;

          rollPushBob = walk * 0.05;
          rollArmShX = -1.22 + u * 0.14; // 双手向前平伸抵住雪球右上方推动
          rollArmShY = 0.10;
          rollArmShZ = 0.34;
          rollArmElX = -0.16;
          rollArmElZ = 0.26;
        } else {
          // 阶段 D（0.86 -> 1.00）：雪球停稳在左侧（-0.66），角色沿外侧收手退回原位站直
          snowBallGroup.visible = true;
          snowShadow.visible = true;
          const u = smoothstep(0.86, 1.0, p);
          const sc = 1.04;
          const rSnow = baseSnowRadius * sc;
          const sx = -0.66;

          snowBallGroup.scale.setScalar(sc);
          snowBallGroup.position.set(sx, rugTopY + rSnow, 0.24);
          snowShadow.position.set(sx, -1.273, 0.24);
          snowShadow.scale.setScalar(sc);

          const endPushX = sx + rSnow + handClearance;
          targetCharX = endPushX + (baseCharX - endPushX) * u;
          targetBodyYaw = -1.38 + (0.24 - -1.38) * u;
          rigPitch = 0.24 * (1 - u);

          rollHipL = -0.26 * (1 - u);
          rollKneeL = 0.48 * (1 - u);
          rollHipR = -0.26 * (1 - u);
          rollKneeR = 0.48 * (1 - u);

          rollArmShX = -1.08 * (1 - u) + -0.06 * u;
          rollArmShY = 0.10 * (1 - u);
          rollArmShZ = 0.38 * (1 - u) + 0.21 * u;
          rollArmElX = -0.16 * (1 - u) + -0.26 * u;
          rollArmElZ = 0.26 * (1 - u);
        }

        bodyOffsetY = computeGroundedLegOffsetY(
          rigPitch,
          rollHipL,
          rollKneeL,
          rollHipR,
          rollKneeR
        );
      } else {
        // 已完成滚雪球并停稳在身旁左侧（x = -0.66，与站立角色留足清晰间距）
        snowBallGroup.visible = true;
        snowShadow.visible = true;
        const gentleBob =
          curSnow.status === "organizing" ? Math.sin(t * 5.5) * 0.025 : 0;
        const sc = 1.04 + gentleBob;
        snowBallGroup.scale.set(sc, sc - gentleBob * 0.5, sc);
        snowBallGroup.position.set(-0.66, rugTopY + baseSnowRadius * 1.04, 0.24);
        snowShadow.position.set(-0.66, -1.273, 0.24);
        snowShadow.scale.setScalar(1.04);
      }

      // =========================================================
      // HEAD, EYES, ARMS & LEGS POSE BY STATE
      // =========================================================
      const gazeYaw = sp.lookX * 0.18;
      const gazePitch = sp.lookY * 0.10;

      let targetHeadYaw = Math.sin(t * 0.9) * 0.12 + gazeYaw;
      let targetHeadPitch = Math.sin(t * 1.2) * 0.04 - 0.02 + gazePitch;
      let targetHeadRoll = Math.sin(t * 0.75) * 0.045;

      if (rec) {
        // 聆听表情：专注前倾竖耳，头微歪倾听
        targetBodyYaw = 0.12;
        targetHeadYaw = gazeYaw * 0.4;
        targetHeadPitch = -0.10;
        targetHeadRoll = 0.15;
      } else if (rollState.active) {
        targetHeadYaw = 0.10;
        targetHeadPitch = 0.18;
        targetHeadRoll = 0;
      } else if (rxn.id === "crown_nuzzle") {
        // 头顶反应 1：闭眼蹭手
        targetHeadYaw = Math.sin(rxn.elapsed * 12) * 0.22;
        targetHeadPitch = -0.12;
        targetHeadRoll = Math.sin(rxn.elapsed * 6) * 0.18;
      } else if (rxn.id === "crown_nod") {
        // 头顶反应 2：开心点头
        targetHeadPitch = Math.sin(rxn.elapsed * 16) * 0.24;
        targetHeadYaw = 0.08;
      } else if (rxn.id === "cheek_tilt_squint") {
        // 脸颊反应 1：歪头眯眼
        targetHeadRoll = 0.36;
        targetHeadYaw = -0.14;
      } else if (rxn.id === "cheek_puff_shy") {
        // 脸颊反应 2：鼓脸后缩
        targetCharZ = 0.10;
        targetHeadPitch = 0.15;
        targetHeadYaw = 0.22;
      } else if (rxn.id === "body_fluff_shake") {
        // 身体反应 1：抖毛
        bodySwayX = Math.sin(rxn.elapsed * 36) * 0.055;
        targetBodyYaw = 0.24 + Math.sin(rxn.elapsed * 32) * 0.22;
        targetHeadRoll = Math.sin(rxn.elapsed * 32) * 0.16;
      } else if (rxn.id === "feeding_happy") {
        // 喂食银鳕鱼：低头欢快咀嚼 + 开心摇尾
        targetHeadPitch = Math.abs(Math.sin(rxn.elapsed * 14)) * 0.20 - 0.06;
        targetHeadYaw = 0.16;
      } else if (isStretching) {
        // 普通待机：伸懒腰
        targetHeadPitch = -0.18;
        targetHeadRoll = 0.06;
      }

      if (rollState.active) {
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

      // Neck Soft-Skin Deformation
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

      // Eyes Expression
      const showHappyArcs =
        hunting ||
        isStretching ||
        rxn.id === "crown_nuzzle" ||
        rxn.id === "crown_nod" ||
        rxn.id === "body_happy_hop" ||
        rxn.id === "feeding_happy";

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

      // Nose Wrinkle / Listening Scale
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

      // Arms & Legs Choreography
      const breatheSwing = Math.sin(t * 2.2);

      if (rollState.active) {
        // 外展环抱推雪球：肩膀外张绕过圆润梨形肚皮，前臂内收轻触球面，踝部反向补偿让靴底始终水平贴地
        leftArm.shoulder.rotation.set(
          rollArmShX + rollPushBob,
          -rollArmShY,
          -rollArmShZ
        );
        leftArm.elbow.rotation.set(rollArmElX, 0, rollArmElZ);
        leftArm.wrist.rotation.set(0.24, 0, 0.08);

        rightArm.shoulder.rotation.set(
          rollArmShX - rollPushBob,
          rollArmShY,
          rollArmShZ
        );
        rightArm.elbow.rotation.set(rollArmElX, 0, -rollArmElZ);
        rightArm.wrist.rotation.set(0.24, 0, -0.08);

        leftLeg.hip.rotation.x = rollHipL;
        leftLeg.knee.rotation.x = rollKneeL;
        leftLeg.ankle.rotation.x = -(rigPitch + rollHipL + rollKneeL);

        rightLeg.hip.rotation.x = rollHipR;
        rightLeg.knee.rotation.x = rollKneeR;
        rightLeg.ankle.rotation.x = -(rigPitch + rollHipR + rollKneeR);
      } else if (rxn.id === "feeding_happy") {
        // 右手捧起银鳕鱼送到嘴边开心吃鱼
        leftArm.shoulder.rotation.set(-0.25, 0, -0.55 + Math.sin(t * 12) * 0.15);
        leftArm.elbow.rotation.set(-0.4, 0, 0);
        leftArm.wrist.rotation.set(0, 0, 0);

        rightArm.shoulder.rotation.set(-1.18, -0.35, 0.15);
        rightArm.elbow.rotation.set(-0.92 + Math.sin(rxn.elapsed * 14) * 0.12, 0, 0);
        rightArm.wrist.rotation.set(0.2, 0, -0.2);
      } else if (hunting || rxn.id === "body_happy_hop") {
        const rWave = Math.sin(t * 14);
        leftArm.shoulder.rotation.set(-0.35, 0, -1.45 + rWave * 0.2);
        leftArm.elbow.rotation.set(-0.4, 0, -0.2);
        rightArm.shoulder.rotation.set(-0.35, 0, 1.45 - rWave * 0.2);
        rightArm.elbow.rotation.set(-0.4, 0, 0.2);
      } else if (isStretching) {
        // 普通待机伸懒腰：双臂高举舒展
        const st = Math.sin(((idleCycle - 7.2) / 2.2) * Math.PI);
        leftArm.shoulder.rotation.set(-0.25 * st, 0, -0.21 - st * 1.85);
        leftArm.elbow.rotation.set(-0.26 * (1 - st), 0, 0);
        rightArm.shoulder.rotation.set(-0.25 * st, 0, 0.21 + st * 1.85);
        rightArm.elbow.rotation.set(-0.26 * (1 - st), 0, 0);
        bodyOffsetY = st * 0.04;
      } else {
        // 自然放松呼吸待机姿态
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

      if (rollState.active) {
        // 推球期间直接同步精确无滞后轨迹，彻底杜绝指数平滑滞后导致的身体撞球穿模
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

      {/* 鼻子热区常驻轻提示与录音中计时浮标（滚雪球期间自动隐藏，窄屏不与右侧喂食胶囊重叠） */}
      {!isRollingSnowball && (
        <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-[31%] z-20">
          {isRecordingNose ? (
            <div className="px-3 py-1 rounded-full bg-[#2563eb]/92 text-white text-[11.5px] font-bold shadow-md flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#fca5a5] animate-ping" />
              <span>聆听中 {recordingSec}s · 松开结束</span>
            </div>
          ) : isPressingNose ? (
            <div className="px-2.5 py-1 rounded-full bg-[#3b82f6]/90 text-white text-[11px] font-bold shadow-xs whitespace-nowrap">
              继续按住开始录音…
            </div>
          ) : (
            <div className="px-2.5 py-0.5 rounded-full bg-white/82 backdrop-blur-xs border border-white text-[#6e4720] text-[10.5px] font-semibold shadow-2xs whitespace-nowrap">
              鼻头：按住说话，松开结束
            </div>
          )}
        </div>
      )}

      {/* 问题雪球状态浮标（第四节：整理未完成显示「正在整理」，整理成功且停稳后显示「查看问题」） */}
      {activeSnowball && !isRollingSnowball && (
        <div className="absolute left-[18%] sm:left-[26%] bottom-[25%] z-20 flex flex-col items-center">
          {activeSnowball.status === "pending_organize" ||
          activeSnowball.status === "organizing" ? (
            <div className="px-3 py-1.5 rounded-full bg-white/94 border border-[#dbeafe] shadow-md text-[12px] font-bold text-[#3b7dd8] flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#60a5fa] animate-pulse" />
              <span>正在整理…</span>
            </div>
          ) : activeSnowball.status === "pending_review" ||
            activeSnowball.status === "publish_failed" ? (
            <button
              onClick={onTapSnowballAction}
              className="px-3.5 py-1.5 rounded-full bg-[#3b82f6] hover:bg-[#2563eb] text-white text-[12.5px] font-bold shadow-[0_4px_14px_rgba(37,99,235,0.35)] cursor-pointer active:scale-95 transition whitespace-nowrap"
            >
              查看问题 ›
            </button>
          ) : activeSnowball.status === "publishing" ? (
            <div className="px-3 py-1.5 rounded-full bg-[#eff6ff] text-[#2563eb] text-[12px] font-bold shadow-xs whitespace-nowrap">
              发布中…
            </div>
          ) : activeSnowball.status === "organize_failed" ? (
            <button
              onClick={onTapSnowballAction}
              className="px-3 py-1.5 rounded-full bg-[#fef2f2] border border-[#fecaca] text-[#dc2626] text-[12px] font-bold shadow-sm cursor-pointer whitespace-nowrap"
            >
              整理失败 · 点击重试
            </button>
          ) : activeSnowball.status === "insufficient_material" ? (
            <button
              onClick={onTapSnowballAction}
              className="px-3 py-1.5 rounded-full bg-[#fffbeb] border border-[#fde68a] text-[#b45309] text-[11.5px] font-bold shadow-sm cursor-pointer whitespace-nowrap"
            >
              素材不足 · 再说几句
            </button>
          ) : (
            <button
              onClick={onTapSnowballAction}
              className="px-3 py-1 rounded-full bg-white/90 text-[#15803d] text-[11.5px] font-bold shadow-xs cursor-pointer whitespace-nowrap"
            >
              已发布 ✓
            </button>
          )}
        </div>
      )}

      {isRollingSnowball && (
        <div className="pointer-events-none absolute left-1/2 bottom-[15.5%] -translate-x-1/2 z-20 px-3.5 py-1 rounded-full bg-white/92 text-[#3b7dd8] text-[12px] font-bold shadow-sm whitespace-nowrap">
          正在滚雪球并整理问题…
        </div>
      )}
    </div>
  );
}
