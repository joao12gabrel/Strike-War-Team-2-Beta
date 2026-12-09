import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type {
  CustomAppearance,
  FactionId,
  HeadgearId,
  OutfitStyleId,
  SoldierCamoId,
  SoldierCharacterId,
  WeaponAttachments,
  WeaponSkinId,
} from '../game/customization';
import {
  animateSoldierRig,
  type ArticulatedSoldierRig,
  createArticulatedSoldier,
} from '../game/soldierModel';
import type { TeamId, WeaponId } from '../game/types';
import { SOLDIER_CHARACTERS } from '../game/customization';
import { buildBlenderSoldierPreview, disposeBlenderSoldierPreview } from '../game/blenderSoldier';

interface CharacterPreview3DProps {
  team: TeamId;
  faction: FactionId;
  characterId: SoldierCharacterId;
  outfitStyle: OutfitStyleId;
  headgearId: HeadgearId;
  soldierCamo: SoldierCamoId;
  weaponId: WeaponId;
  weaponSkinId: WeaponSkinId;
  attachments: WeaponAttachments;
  focusMode: 'full' | 'weapon';
  onToggleFocus: () => void;
  playerName: string;
  customAppearance?: CustomAppearance;
}

/**
 * Enquadramento do palco do arsenal.
 *
 * Antes: FOV 34° a 3,20 m (1,85 m no modo arma) mostrava só ~1,96 m
 * verticais — menos do que o soldado (1,80 m no rig do jogo, até 2,20 m
 * no modelo Blender com variantes) mais o pedestal. Resultado no telemóvel:
 * cabeça/pés cortados, arma de frente (fina, quase invisível) e silhueta
 * escura encostada às bordas.
 *
 * Agora a distância é calculada a partir do aspect real do contentor para
 * caber sempre o envelope completo (topo do capacete/NVG → base do
 * pedestal, e a largura da arma em diagonal), com margem, em retrato e
 * paisagem. O modo arma aproxima só um pouco: continua a ver-se o corpo
 * inteiro, sem cortar cabeça, pés nem cano/ogiva.
 */
export const PREVIEW_FRAMING = {
  fovDeg: 36,
  /**
   * Envelope vertical a caber no ecrã (m): base do pedestal → topo.
   * Medido nos modelos: rig do jogo até 1,80 m; modelo Blender até
   * 2,20 m (antena/NVG das variantes) — daí envelopes separados, para
   * nenhum dos dois ficar cortado nem pequeno demais.
   */
  subjectTopY: { rig: 1.88, blender: 2.26 },
  subjectBottomY: -0.13,
  /** Fração da altura do ecrã ocupada pelo envelope (resto = margem). */
  fillY: { full: 0.85, weapon: 0.9 },
  /** Fração da largura ocupada pelo envelope horizontal (arma/pedestal). */
  fillX: { full: 0.86, weapon: 0.9 },
  lookY: { full: 0.9, weapon: 0.95 },
  /** O modelo Blender é mais alto: centro do envelope sobe este valor. */
  blenderLookYOffset: 0.17,
  /** Altura da câmara acima do ponto olhado (ligeiro ângulo de cima). */
  camHeightAboveLook: { full: 0.3, weapon: 0.26 },
} as const;

/**
 * Raio (m) da ponta do cano/ogiva ao eixo de rotação, medido no rig com a
 * pose de apresentação. De frente a arma quase não ocupa largura; de lado
 * (rotação 360°) é este raio que tem de caber — por isso a distância de
 * largura depende do yaw atual: a câmara afasta-se suavemente ao passar de
 * lado em vez de manter o soldado pequeno o tempo todo.
 */
const WEAPON_MUZZLE_RADIUS: Record<WeaponId, number> = {
  vk7: 1.14,
  m870: 1.21,
  awpx: 1.44,
  mpx9: 0.95,
  scarh: 1.23,
  bazuca: 1.73,
  faca: 0.72,
};

/** Raio do pedestal (m) — largura mínima a caber em qualquer ângulo. */
const PEDESTAL_RADIUS = 0.765;

export function previewFitDistance(
  aspect: number,
  focusMode: 'full' | 'weapon',
  weaponId: WeaponId,
  blenderModel = false,
  /** Yaw atual da rotação; omitido = pior caso (arma totalmente de lado). */
  yaw?: number,
): number {
  const safeAspect = Math.min(3, Math.max(0.35, aspect || 1));
  const halfTan = Math.tan(THREE.MathUtils.degToRad(PREVIEW_FRAMING.fovDeg) / 2);
  const subjectHeight =
    PREVIEW_FRAMING.subjectTopY[blenderModel ? 'blender' : 'rig'] -
    PREVIEW_FRAMING.subjectBottomY;
  const distForHeight = subjectHeight / PREVIEW_FRAMING.fillY[focusMode] / (2 * halfTan);

  const sideFactor = yaw === undefined ? 1 : Math.abs(Math.sin(yaw));
  const halfExtent = blenderModel
    ? Math.max(PEDESTAL_RADIUS, 0.7 + 0.12 * sideFactor)
    : Math.max(PEDESTAL_RADIUS, WEAPON_MUZZLE_RADIUS[weaponId] * sideFactor);
  const distForWidth = halfExtent / (PREVIEW_FRAMING.fillX[focusMode] * halfTan * safeAspect);
  // Teto ao afastamento de lado (+38%): em retrato estreito com bazuca/AWP
  // a ponta pode beijar a borda no instante exato de lado, mas o soldado
  // nunca encolhe para metade do ecrã só por causa da rotação.
  const cappedWidth = Math.min(distForWidth, distForHeight * 1.38);
  return THREE.MathUtils.clamp(Math.max(distForHeight, cappedWidth), 3.3, 7.5);
}

/**
 * Pose de apresentação da arma (só neste preview): cano em diagonal à
 * frente do peito em vez de apontado direito à câmara, e o conjunto
 * empurrado para a frente para a coronha não atravessar o colete/ombro.
 */
export const WEAPON_PREVIEW_POSE: Record<WeaponId, { yaw: number; forward: number }> = {
  vk7: { yaw: 0.32, forward: 0.09 },
  m870: { yaw: 0.3, forward: 0.09 },
  awpx: { yaw: 0.26, forward: 0.08 },
  mpx9: { yaw: 0.36, forward: 0.09 },
  scarh: { yaw: 0.28, forward: 0.08 },
  bazuca: { yaw: 0.2, forward: 0.06 },
  faca: { yaw: 0.45, forward: 0.12 },
};

export interface PreviewWeaponPoseState {
  rig: ArticulatedSoldierRig | null;
  position: THREE.Vector3;
  rotation: THREE.Euler;
}

export function createPreviewWeaponPoseState(): PreviewWeaponPoseState {
  return { rig: null, position: new THREE.Vector3(), rotation: new THREE.Euler() };
}

/**
 * animateSoldierRig amortece posição/rotação do weaponHolder a partir do
 * valor do frame anterior. Sem repor a base (pré-desvio) antes de animar,
 * o desvio de apresentação acumularia frame a frame (yaw de equilíbrio
 * ~4× o pedido a 60 fps) e a arma rodaria de lado através do corpo.
 */
export function restorePreviewWeaponPose(
  state: PreviewWeaponPoseState,
  rig: ArticulatedSoldierRig,
): void {
  if (state.rig !== rig) return;
  rig.weaponHolder.position.copy(state.position);
  rig.weaponHolder.rotation.copy(state.rotation);
}

/** Guarda a base pós-animação e aplica o desvio de apresentação uma vez. */
export function applyPreviewWeaponPose(
  state: PreviewWeaponPoseState,
  rig: ArticulatedSoldierRig,
  weaponId: WeaponId,
): void {
  state.rig = rig;
  state.position.copy(rig.weaponHolder.position);
  state.rotation.copy(rig.weaponHolder.rotation);
  const pose = WEAPON_PREVIEW_POSE[weaponId];
  rig.weaponHolder.rotation.y += pose.yaw;
  rig.weaponHolder.translateZ(-pose.forward);
  rig.weaponHolder.translateY(0.015);
}

function createStudioShadowDisc(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const CharacterPreview3D: React.FC<CharacterPreview3DProps> = ({
  team,
  faction,
  characterId,
  outfitStyle,
  headgearId,
  soldierCamo,
  weaponId,
  weaponSkinId,
  attachments,
  focusMode,
  onToggleFocus,
  playerName,
  customAppearance,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [showBlender, setShowBlender] = useState(false);
  const showBlenderRef = useRef(false);
  showBlenderRef.current = showBlender;

  const dragStateRef = useRef<{
    active: boolean;
    lastX: number;
    lastTime: number;
    /** Ângulo pedido (arrastar + rotação automática + inércia). */
    targetYaw: number;
    /** Ângulo mostrado, amortecido atrás do alvo para rodar sem solavancos. */
    displayYaw: number;
    /** Velocidade angular (rad/s) ao largar o arrastar. */
    velocity: number;
  }>({
    active: false,
    lastX: 0,
    lastTime: 0,
    // 3/4 hero stance bem aberta: corpo e arma em diagonal, nada de frente
    // fina para a câmara logo ao abrir o arsenal.
    targetYaw: 0.55,
    displayYaw: 0.55,
    velocity: 0,
  });
  const aspectRef = useRef(1);

  const focusRef = useRef(focusMode);
  focusRef.current = focusMode;
  const weaponRef = useRef(weaponId);
  weaponRef.current = weaponId;

  const sceneRefs = useRef<{
    scene: THREE.Scene;
    stageGroup: THREE.Group;
    shadowTex: THREE.CanvasTexture;
    rig: ArticulatedSoldierRig | null;
    blenderGroup: THREE.Group | null;
    ringMat: THREE.MeshBasicMaterial;
  } | null>(null);

  // Initialize isolated 3D showroom renderer once
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    const handleContextRestored = () => {
      setWebglFailed(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(PREVIEW_FRAMING.fovDeg, 1, 0.1, 30);
    camera.position.set(0, 1.23, 4);

    // Luz de estúdio reforçada e equilibrada (antes: hemi 1,15 / key 2,2 /
    // rim 1,55 / exposição 1,15 — o uniforme escuro lia-se quase preto).
    // Ambiente com bounce do chão claro, key quente, fill frontal do lado
    // da câmara (a frente do soldado nunca fica em sombra), rim frio atrás
    // para separar a silhueta do fundo e um toque quente baixo no pedestal.
    const ambientLight = new THREE.HemisphereLight(0xc7dcff, 0x334155, 1.5);
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.9);
    keyLight.position.set(3, 4.5, 3.8);
    const fillLight = new THREE.DirectionalLight(0xdbeafe, 1.05);
    fillLight.position.set(-2.4, 1.7, 4.6);
    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 2.3);
    rimLight.position.set(-3, 3.2, -3.6);
    const pedestalGlow = new THREE.PointLight(0xffb36b, 5, 6, 2);
    pedestalGlow.position.set(0, 0.35, 2.6);
    scene.add(ambientLight, keyLight, fillLight, rimLight, pedestalGlow);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // Pedestal de showroom: mais estreito (Ø1,52 m em vez de 1,72 m) para
    // não roubar largura ao soldado em retrato, e mais claro para os pés e
    // as botas se lerem em vez de sumirem num disco preto.
    const pedGeo = new THREE.CylinderGeometry(0.68, 0.76, 0.11, 40);
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x273549,
      roughness: 0.42,
      metalness: 0.5,
    });
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.055;
    stageGroup.add(ped);

    const pedTopGeo = new THREE.CircleGeometry(0.68, 40);
    const pedTopMat = new THREE.MeshStandardMaterial({
      color: 0x3b4f6e,
      roughness: 0.55,
      metalness: 0.35,
    });
    const pedTop = new THREE.Mesh(pedTopGeo, pedTopMat);
    pedTop.rotation.x = -Math.PI / 2;
    pedTop.position.y = 0.001;
    stageGroup.add(pedTop);

    const ringGeo = new THREE.RingGeometry(0.645, 0.685, 56);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.004;
    stageGroup.add(ring);

    const outerRingGeo = new THREE.RingGeometry(0.74, 0.765, 56);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = -0.108;
    stageGroup.add(outerRing);

    const shadowTex = createStudioShadowDisc();
    sceneRefs.current = {
      scene,
      stageGroup,
      shadowTex,
      rig: null,
      blenderGroup: null,
      ringMat,
    };

    const syncSize = () => {
      const w = Math.max(120, container.clientWidth);
      const h = Math.max(120, container.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      aspectRef.current = camera.aspect;
      camera.updateProjectionMatrix();
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);

    let rafId = 0;
    let prevTime = performance.now();
    // 0 = ainda sem enquadramento: o primeiro frame salta direto para a
    // distância certa (sem zoom de abertura a cortar o corpo).
    let camZ = 0;
    let camY: number =
      PREVIEW_FRAMING.lookY.full + PREVIEW_FRAMING.camHeightAboveLook.full;
    let lookY: number = PREVIEW_FRAMING.lookY.full;
    const weaponPoseState = createPreviewWeaponPoseState();

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      const drag = dragStateRef.current;
      if (!drag.active) {
        // Rotação automática lenta + inércia do último arrastar, a decair.
        drag.targetYaw += dt * (0.16 + drag.velocity);
        drag.velocity *= Math.exp(-2.2 * dt);
        if (Math.abs(drag.velocity) < 0.001) drag.velocity = 0;
      }
      drag.displayYaw = THREE.MathUtils.damp(
        drag.displayYaw,
        drag.targetYaw,
        drag.active ? 18 : 10,
        dt,
      );

      const refs = sceneRefs.current;
      if (refs?.blenderGroup) {
        refs.blenderGroup.visible = showBlenderRef.current;
        refs.blenderGroup.rotation.y = drag.displayYaw;
      }
      if (refs?.rig) {
        refs.rig.root.visible = !showBlenderRef.current;
        refs.rig.root.rotation.y = Math.PI + drag.displayYaw;
        // Repor a base pré-desvio para o desvio de apresentação não
        // acumular através do amortecimento do animateSoldierRig.
        restorePreviewWeaponPose(weaponPoseState, refs.rig);
        animateSoldierRig(
          refs.rig,
          dt,
          0,
          false,
          0,
          0.02,
          false,
          true,
          weaponRef.current,
          false,
        );
        // Pose de apresentação sobre a animação idle: arma em diagonal à
        // frente do peito (perfil visível, não de frente fina) e empurrada
        // para a frente para não atravessar colete/ombro.
        applyPreviewWeaponPose(weaponPoseState, refs.rig, weaponRef.current);
      }

      const focus = focusRef.current;
      const targetZ = previewFitDistance(
        aspectRef.current,
        focus,
        weaponRef.current,
        showBlenderRef.current,
        drag.displayYaw,
      );
      const targetLookY =
        PREVIEW_FRAMING.lookY[focus] +
        (showBlenderRef.current ? PREVIEW_FRAMING.blenderLookYOffset : 0);
      const targetY = targetLookY + PREVIEW_FRAMING.camHeightAboveLook[focus];
      if (camZ === 0) {
        camZ = targetZ;
        camY = targetY;
        lookY = targetLookY;
      } else {
        camZ = THREE.MathUtils.damp(camZ, targetZ, 5, dt);
        camY = THREE.MathUtils.damp(camY, targetY, 5, dt);
        lookY = THREE.MathUtils.damp(lookY, targetLookY, 5, dt);
      }

      camera.position.set(0, camY, camZ);
      camera.lookAt(0, lookY, 0);
      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      if (sceneRefs.current?.rig) {
        sceneRefs.current.stageGroup.remove(sceneRefs.current.rig.root);
        sceneRefs.current.rig.dispose();
      }
      if (sceneRefs.current?.blenderGroup) {
        sceneRefs.current.stageGroup.remove(sceneRefs.current.blenderGroup);
        disposeBlenderSoldierPreview(sceneRefs.current.blenderGroup);
      }
      pedGeo.dispose();
      pedMat.dispose();
      pedTopGeo.dispose();
      pedTopMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      outerRingGeo.dispose();
      outerRingMat.dispose();
      shadowTex.dispose();
      renderer.dispose();
      sceneRefs.current = null;
    };
  }, []);

  // Rebuild 3D soldier immediately whenever any character, outfit, headgear, camo, weapon skin, or attachment changes
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;

    if (refs.rig) {
      refs.stageGroup.remove(refs.rig.root);
      refs.rig.dispose();
      refs.rig = null;
    }

    const rig = createArticulatedSoldier(
      team,
      refs.shadowTex,
      soldierCamo,
      undefined,
      faction,
      {
        characterId,
        outfitStyle,
        headgearId,
        weaponSkinId,
        attachments,
        customAppearance,
      },
    );
    rig.root.position.set(0, 0, 0);
    // Silhueta um pouco mais larga/profunda (sem crescer em altura) para o
    // soldado não ler "fino" no palco; pés continuam em y=0.
    rig.root.scale.set(1.07, 1, 1.05);
    rig.root.rotation.y = Math.PI + dragStateRef.current.displayYaw;
    refs.stageGroup.add(rig.root);
    refs.rig = rig;
    refs.ringMat.color.setHex(team === 'blue' ? 0x3b82f6 : 0xef4444);
  }, [team, faction, characterId, outfitStyle, headgearId, soldierCamo, weaponSkinId, attachments, customAppearance]);

  // Modelo Blender (mais realista) para preview; o modelo articulado do jogo mantém-se
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs) return;
    if (refs.blenderGroup) {
      refs.stageGroup.remove(refs.blenderGroup);
      disposeBlenderSoldierPreview(refs.blenderGroup);
      refs.blenderGroup = null;
    }
    if (!showBlender || customAppearance) return; // personalização vê-se no rig do jogo
    const group = buildBlenderSoldierPreview(team, SOLDIER_CHARACTERS[characterId].accentHex, {
      characterId,
      faction,
    });
    // Mesma leitura de silhueta do rig do jogo; altura intacta para o
    // envelope de enquadramento (topo ~1,94 m com variantes) continuar válido.
    group.scale.set(1.06, 1, 1.05);
    group.rotation.y = dragStateRef.current.displayYaw;
    refs.stageGroup.add(group);
    refs.blenderGroup = group;
  }, [showBlender, team, characterId, faction, customAppearance]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStateRef.current.active = true;
    dragStateRef.current.lastX = e.clientX;
    dragStateRef.current.lastTime = e.timeStamp;
    dragStateRef.current.velocity = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active) return;
    const dx = e.clientX - drag.lastX;
    drag.lastX = e.clientX;
    const dYaw = dx * 0.012;
    drag.targetYaw += dYaw;
    const dt = Math.max(1, e.timeStamp - drag.lastTime) / 1000;
    drag.lastTime = e.timeStamp;
    // Velocidade suavizada para a inércia ao largar (clamp anti-rodopio).
    drag.velocity = THREE.MathUtils.clamp(
      drag.velocity * 0.65 + (dYaw / dt) * 0.35,
      -5,
      5,
    );
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
  };

  return (
    <div
      className="relative w-full h-full select-none overflow-hidden rounded-xl border border-white/10"
      style={{
        // Fundo com vida mas luminoso atrás do soldado (halo azul-acinzentado
        // + calor âmbar junto ao pedestal); o escuro fica só nas bordas.
        background:
          'radial-gradient(ellipse 90% 62% at 50% 36%, rgba(125, 170, 235, 0.42) 0%, rgba(59, 92, 150, 0.30) 42%, rgba(21, 32, 54, 0.55) 72%, rgba(10, 15, 26, 1) 100%),' +
          'radial-gradient(ellipse 70% 34% at 50% 96%, rgba(245, 158, 11, 0.20) 0%, rgba(245, 158, 11, 0) 70%),' +
          'linear-gradient(180deg, #263650 0%, #16223a 55%, #0a0f1a 100%)',
      }}
    >
      {webglFailed ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-slate-300">
          <svg viewBox="0 0 80 120" className="w-20 h-28 fill-current text-blue-400/80 mb-2">
            <circle cx="40" cy="22" r="13" />
            <rect x="24" y="38" width="32" height="42" rx="6" />
            <rect x="25" y="82" width="12" height="32" rx="4" />
            <rect x="43" y="82" width="12" height="32" rx="4" />
          </svg>
          <span className="font-display text-lg font-bold text-white">{playerName}</span>
        </div>
      ) : (
        <div
          ref={hostRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
          aria-label="Pré-visualização 3D do operador"
        />
      )}

      {/* Vinheta suave só nas bordas — nunca sobre o soldado ao centro */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 105% 92% at 50% 46%, rgba(0,0,0,0) 58%, rgba(4, 8, 16, 0.42) 100%)',
        }}
      />

      {/* Etiquetas fora da cabeça do soldado (centro livre): nome no
          canto superior esquerdo, dica de rotação no superior direito
          e os botões de modelo/foco nos cantos inferiores. Antes os
          três estavam numa fila no topo, sobre a cabeça, e cortavam
          em ecrãs estreitos. */}
      <div className="absolute top-2 left-2 right-2 flex items-start justify-between gap-2 pointer-events-none">
        <span className="min-w-0 max-w-[58%] truncate px-2 py-1 rounded-md bg-black/45 border border-white/10 text-[11px] font-bold tracking-wider text-slate-100">
          {playerName} · {team === 'blue' ? 'AZUL' : 'VERM.'}
        </span>
        <span className="shrink-0 px-2 py-1 rounded-full bg-black/40 text-[10px] font-semibold text-slate-200 whitespace-nowrap">
          Arrastar 360°
        </span>
      </div>
      <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between gap-2 pointer-events-none">
        <button
          type="button"
          onClick={() => setShowBlender((v) => !v)}
          className={`pointer-events-auto min-w-0 px-2 py-1 rounded-md border text-[10px] font-bold transition-colors whitespace-nowrap ${
            showBlender
              ? 'bg-amber-500 text-black border-amber-300'
              : 'bg-black/55 hover:bg-black/75 border-white/15 text-slate-200'
          }`}
        >
          {showBlender ? 'Modelo do Jogo' : 'Modelo Blender'}
        </button>
        <button
          type="button"
          onClick={onToggleFocus}
          className="pointer-events-auto shrink-0 px-2 py-1 rounded-md bg-black/55 hover:bg-black/75 border border-white/15 text-[10px] font-bold text-slate-200 transition-colors whitespace-nowrap"
        >
          {focusMode === 'weapon' ? 'Ver Corpo' : 'Ver Arma'}
        </button>
      </div>
    </div>
  );
};
