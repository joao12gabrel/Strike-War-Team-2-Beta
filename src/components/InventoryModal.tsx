import React, { useEffect, useState } from 'react';
import { Check, Crosshair, Lock, Palette, User, Wrench, X } from 'lucide-react';
import {
  ATTACHMENTS_CATALOG,
  CUSTOM_ACCESSORIES,
  CUSTOM_BODY_STYLES,
  CUSTOM_COLOR_PALETTE,
  CUSTOM_FACE_PALETTE,
  CUSTOM_FACE_STYLES,
  onlinePrice,
  HEADGEAR_STYLES,
  OUTFIT_STYLES,
  SOLDIER_CAMOS,
  SOLDIER_CHARACTERS,
  WEAPON_SKINS,
  type BarrelAttachmentId,
  type GripAttachmentId,
  type HeadgearId,
  type MagAttachmentId,
  type OpticAttachmentId,
  type OutfitStyleId,
  type PlayerLoadout,
  type SoldierCamoId,
  type SoldierCharacterId,
  type CustomAppearance,
  type WeaponSkinId,
  levelFromXp,
} from '../game/customization';
import type { WeaponId } from '../game/types';
import { WEAPON_ORDER, WEAPONS } from '../game/weapons';
import { CharacterPreview3D } from './CharacterPreview3D';

interface InventoryModalProps {
  open: boolean;
  loadout: PlayerLoadout;
  onChangeLoadout: (next: PlayerLoadout) => void;
  onClose: () => void;
}

type ShopTab = 'armas' | 'operador' | 'skins' | 'melhorias' | 'online';
type OperatorSubTab = 'criar' | 'agentes' | 'farda' | 'capacete';

const SKIN_KEY_BY_WEAPON: Record<
  WeaponId,
  'vk7Skin' | 'm870Skin' | 'awpxSkin' | 'mpx9Skin' | 'scarhSkin' | 'bazucaSkin'
> = {
  vk7: 'vk7Skin',
  m870: 'm870Skin',
  awpx: 'awpxSkin',
  mpx9: 'mpx9Skin',
  scarh: 'scarhSkin',
  bazuca: 'bazucaSkin',
  faca: 'vk7Skin', // faca não tem skin da loja: campo ignorado
};

const WeaponSilhouette: React.FC<{ id: WeaponId; className?: string }> = ({ id, className = 'w-16 h-6' }) => {
  if (id === 'vk7') {
    return (
      <svg viewBox="0 0 80 28" className={`${className} fill-current`}>
        <rect x="10" y="9" width="38" height="6" rx="1.2" />
        <rect x="48" y="10.5" width="24" height="3" rx="0.6" />
        <rect x="24" y="15" width="6" height="10" rx="1" transform="rotate(14 26 15)" />
        <rect x="2" y="9.5" width="9" height="8" rx="1" />
        <rect x="22" y="6" width="12" height="3" rx="0.8" />
      </svg>
    );
  }
  if (id === 'm870') {
    return (
      <svg viewBox="0 0 80 28" className={`${className} fill-current`}>
        <rect x="18" y="9" width="28" height="6" rx="1.2" />
        <rect x="46" y="9.8" width="28" height="3.2" />
        <rect x="36" y="13.5" width="18" height="3.6" rx="1" />
        <polygon points="4,12 18,9 18,15 6,20" />
      </svg>
    );
  }
  if (id === 'awpx') {
    return (
      <svg viewBox="0 0 80 28" className={`${className} fill-current`}>
        <rect x="15" y="11" width="32" height="5" rx="1.2" />
        <rect x="47" y="11.5" width="29" height="2.4" />
        <rect x="23" y="5.5" width="18" height="3.8" rx="1.2" />
        <rect x="3" y="11" width="13" height="7" rx="1.2" />
      </svg>
    );
  }
  if (id === 'mpx9') {
    return (
      <svg viewBox="0 0 80 28" className={`${className} fill-current`}>
        <rect x="18" y="8" width="30" height="6" rx="1.2" />
        <rect x="48" y="9.5" width="18" height="3.2" />
        <rect x="33" y="14" width="5" height="11" rx="1" />
        <rect x="21" y="14" width="4.5" height="8" rx="1" transform="rotate(12 23 14)" />
        <rect x="8" y="9" width="10" height="3.5" rx="1" />
      </svg>
    );
  }
  if (id === 'faca') {
    return (
      <svg viewBox="0 0 80 28" className={`${className} fill-current`}>
        <polygon points="30,6 72,11 74,14 32,17" />
        <rect x="24" y="7" width="4" height="12" rx="1" />
        <rect x="6" y="10" width="18" height="6" rx="2" />
      </svg>
    );
  }
  if (id === 'bazuca') {
    return (
      <svg viewBox="0 0 80 28" className={`${className} fill-current`}>
        <polygon points="66,7 78,14 66,21" />
        <rect x="16" y="9.5" width="50" height="9" rx="3" />
        <polygon points="4,6.5 16,9.5 16,18.5 4,21.5" />
        <rect x="30" y="4.5" width="13" height="4" rx="1.2" />
        <rect x="26" y="18.5" width="5" height="8" rx="1" />
        <rect x="48" y="18.5" width="5" height="8" rx="1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 28" className={`${className} fill-current`}>
      <rect x="13" y="8.5" width="38" height="6.8" rx="1.2" />
      <rect x="51" y="10.2" width="23" height="2.8" />
      <rect x="27" y="5" width="16" height="3.2" rx="1" />
      <rect x="30" y="15.3" width="7" height="9.5" rx="1" transform="rotate(8 32 15)" />
      <polygon points="3,8.5 13,8.5 13,16.5 3,15" />
    </svg>
  );
};

export const InventoryModal: React.FC<InventoryModalProps> = ({
  open,
  loadout,
  onChangeLoadout,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ShopTab>('armas');
  const [operatorTab, setOperatorTab] = useState<OperatorSubTab>('criar');
  const [customTarget, setCustomTarget] = useState<'jogador' | 'bots'>('jogador');
  const [previewWeaponId, setPreviewWeaponId] = useState<WeaponId>('vk7');
  const [focusMode, setFocusMode] = useState<'full' | 'weapon'>('full');

  // Temporary 3D preview overrides (so locked items can be inspected on the 3D soldier before buying)
  const [previewChar, setPreviewChar] = useState<SoldierCharacterId | null>(null);
  const [previewOutfit, setPreviewOutfit] = useState<OutfitStyleId | null>(null);
  const [previewHeadgear, setPreviewHeadgear] = useState<HeadgearId | null>(null);
  const [previewCamo, setPreviewCamo] = useState<SoldierCamoId | null>(null);
  const [previewSkin, setPreviewSkin] = useState<WeaponSkinId | null>(null);

  useEffect(() => {
    if (!open) {
      setPreviewChar(null);
      setPreviewOutfit(null);
      setPreviewHeadgear(null);
      setPreviewCamo(null);
      setPreviewSkin(null);
      return;
    }
    setFocusMode(activeTab === 'armas' || activeTab === 'melhorias' ? 'weapon' : 'full');
  }, [open, activeTab]);

  if (!open) return null;

  const pts = loadout.tacticalPoints ?? 0;
  const unlockedWeapons = loadout.unlockedWeapons ?? ['vk7', 'm870', 'awpx'];
  const unlockedChars = loadout.unlockedCharacters ?? ['operador_alpha'];
  const unlockedOutfits = loadout.unlockedOutfits ?? ['padrao_tatico'];
  const unlockedHeadgear = loadout.unlockedHeadgear ?? ['capacete_tatico'];
  const unlockedCamos = loadout.unlockedCamos ?? ['azul_tatico'];
  const unlockedSkins = loadout.unlockedSkins ?? ['padrao'];
  const unlockedAttachments = loadout.unlockedAttachments ?? [];

  const activeChar =
    activeTab === 'operador' && operatorTab === 'criar' && customTarget === 'jogador'
      ? (loadout.onlineCharacterId ?? loadout.characterId)
      : (previewChar ?? loadout.characterId ?? 'operador_alpha');
  const editingAppearance: CustomAppearance =
    customTarget === 'bots' ? loadout.botCustomAppearance : loadout.customAppearance;
  const setEditingAppearance = (patch: Partial<CustomAppearance>) =>
    onChangeLoadout(
      customTarget === 'bots'
        ? { ...loadout, botCustomAppearance: { ...loadout.botCustomAppearance, ...patch, enabled: true } }
        : { ...loadout, customAppearance: { ...loadout.customAppearance, ...patch, enabled: true } },
    );
  const activeOutfit = previewOutfit ?? loadout.outfitStyle ?? 'padrao_tatico';
  const activeHeadgear = previewHeadgear ?? loadout.headgearId ?? 'capacete_tatico';
  const activeCamo = previewCamo ?? loadout.soldierCamo ?? 'azul_tatico';
  const skinField = SKIN_KEY_BY_WEAPON[previewWeaponId];
  const equippedSkin = loadout[skinField] ?? 'padrao';
  const activeSkin = previewSkin ?? equippedSkin;

  const selectedWeaponSpec = WEAPONS[previewWeaponId];
  const weaponUnlocked =
    selectedWeaponSpec.unlockCost === 0 || unlockedWeapons.includes(previewWeaponId);

  const barrel = loadout.attachments?.barrel ?? 'padrao';
  const mag = loadout.attachments?.magazine ?? 'padrao';
  const grip = loadout.attachments?.grip ?? 'padrao';
  const optic = loadout.attachments?.optic ?? 'padrao';

  const effDmg =
    selectedWeaponSpec.pellets > 1
      ? selectedWeaponSpec.damage * selectedWeaponSpec.pellets
      : selectedWeaponSpec.damage;
  const dmgPct = Math.min(100, Math.round((effDmg / 115) * 100));
  const rpm = Math.round(60 / selectedWeaponSpec.fireInterval);
  const rpmPct = Math.min(100, Math.round((rpm / 950) * 100));
  let recoilVal = selectedWeaponSpec.recoilKick;
  if (barrel === 'compensador') recoilVal *= 0.65;
  else if (barrel === 'supressor') recoilVal *= 0.75;
  const controlPct = Math.max(15, Math.min(100, Math.round((1 - recoilVal / 0.07) * 100)));
  const isBazuca = previewWeaponId === 'bazuca';
  const effMag = !isBazuca && mag === 'estendido' ? Math.round(selectedWeaponSpec.magSize * 1.35) : selectedWeaponSpec.magSize;
  const effReload = !isBazuca && grip === 'punho_tatico' ? +(selectedWeaponSpec.reloadDuration * 0.75).toFixed(2) : selectedWeaponSpec.reloadDuration;

  const handleBuyWeapon = (wId: WeaponId) => {
    const cost = WEAPONS[wId].unlockCost;
    if (unlockedWeapons.includes(wId) || pts < cost) return;
    onChangeLoadout({
      ...loadout,
      tacticalPoints: pts - cost,
      unlockedWeapons: Array.from(new Set([...unlockedWeapons, wId])),
    });
  };

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-2 wide:p-5"
      role="dialog"
      aria-label="Arsenal CS:GO"
    >
      <div className="w-full max-w-5xl h-[94%] short:h-[96%] lg:h-[min(640px,94%)] flex flex-col rounded-xl border border-white/15 bg-[#0b0f17] shadow-2xl text-slate-100 overflow-hidden">
        {/* Sleek CS:GO Top Bar */}
        <div className="flex items-center justify-between gap-2 wide:gap-3 px-3 wide:px-4 py-2.5 border-b border-white/10 bg-[#101622] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="font-display text-lg wide:text-2xl font-extrabold tracking-wide text-white whitespace-nowrap">
              ARSENAL
            </h2>
            <span className="hidden wider:inline text-xs text-slate-400 whitespace-nowrap">
              · Personalização em Tempo Real
            </span>
          </div>

          <div className="flex items-center gap-2 wide:gap-3 shrink-0">
            <span className="font-mono-hud tabular-nums text-[11px] wide:text-sm font-extrabold text-amber-300 whitespace-nowrap">
              {pts} PTS · NÍVEL {levelFromXp(loadout.xp ?? 0).level}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 px-2.5 wide:px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition-colors whitespace-nowrap"
            >
              <span>GUARDAR</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Main Split: Live 3D Stage (Always visible on mobile & desktop!) + Visual Grid */}
        <div className="flex-1 min-h-0 flex flex-col short:grid short:grid-cols-12 lg:grid lg:grid-cols-12">
          {/* LEFT / TOP: Live 3D Operator & Weapon Stage */}
          {/* Palco alto no telemóvel (antes 220px: soldado pequeno/fino e
              cortado) sem roubar o catálogo todo — este faz scroll. */}
          <div className="h-[clamp(272px,42dvh,344px)] short:h-full short:col-span-5 lg:h-full lg:col-span-5 p-3 pb-2 short:p-2.5 lg:p-4 flex flex-col gap-2 shrink-0 bg-[linear-gradient(180deg,#141e33_0%,#0d1424_100%)] border-b short:border-b-0 short:border-r lg:border-b-0 lg:border-r border-white/10">
            <div className="flex-1 min-h-0">
              <CharacterPreview3D
                team={loadout.playerSide}
                faction={loadout.playerFaction}
                characterId={activeChar}
                outfitStyle={activeOutfit}
                headgearId={activeHeadgear}
                soldierCamo={activeCamo}
                weaponId={previewWeaponId}
                weaponSkinId={activeSkin}
                attachments={loadout.attachments}
                focusMode={focusMode}
                onToggleFocus={() => setFocusMode((m) => (m === 'full' ? 'weapon' : 'full'))}
                playerName={loadout.playerName || 'JOGADOR'}
                customAppearance={
                  activeTab === 'operador' && operatorTab === 'criar'
                    ? { ...editingAppearance, enabled: true }
                    : undefined
                }
              />
            </div>

            {/* Compact Name + Side Quick Switch directly under 3D Soldier */}
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="text"
                maxLength={14}
                value={loadout.playerName}
                onChange={(e) =>
                  onChangeLoadout({ ...loadout, playerName: e.target.value.toUpperCase() })
                }
                className="flex-1 min-w-0 rounded-lg bg-[#151c2b] border border-white/15 px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-blue-400"
                placeholder="OPERADOR"
                aria-label="Nome de operador"
              />
              <div className="flex rounded-lg bg-[#151c2b] p-0.5 border border-white/10 shrink-0">
                <button
                  type="button"
                  onClick={() => onChangeLoadout({ ...loadout, playerSide: 'blue' })}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold transition-colors ${
                    loadout.playerSide === 'blue' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  AZUL
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLoadout({ ...loadout, playerSide: 'red' })}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold transition-colors ${
                    loadout.playerSide === 'red' ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  VERM.
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT / BOTTOM: Visual Icon & Swatch Catalog */}
          <div className="flex-1 min-h-0 short:col-span-7 lg:col-span-7 flex flex-col bg-[#0b0f17]">
            {/* 4 Clean Category Tabs */}
            <div className="grid grid-cols-5 gap-1 p-2.5 border-b border-white/10 bg-[#0f1420] shrink-0">
              {(
                [
                  { id: 'armas', label: 'Armas', Icon: Crosshair },
                  { id: 'operador', label: 'Operador', Icon: User },
                  { id: 'skins', label: 'Skins', Icon: Palette },
                  { id: 'melhorias', label: 'Melhorias', Icon: Wrench },
                  { id: 'online', label: 'Online', Icon: Palette },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex min-w-0 items-center justify-center gap-1 wide:gap-1.5 py-2 px-1 wide:px-2 rounded-lg text-[11px] wide:text-xs font-bold transition-colors whitespace-nowrap ${
                    activeTab === id
                      ? 'bg-amber-500 text-black'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* Scrollable Visual Selection Body */}
            <div className="flex-1 overflow-y-auto p-3 wide:p-4 space-y-4">
              {/* TAB 1: ARMAS (Visual Silhouettes + Compact Bar Telemetry) */}
              {activeTab === 'armas' && (
                <>
                  <div className="grid grid-cols-2 wide:grid-cols-3 gap-2">
                    {WEAPON_ORDER.map((wId) => {
                      const spec = WEAPONS[wId];
                      const owned = spec.unlockCost === 0 || unlockedWeapons.includes(wId);
                      const selected = previewWeaponId === wId;
                      return (
                        <button
                          key={wId}
                          type="button"
                          onClick={() => {
                            setPreviewWeaponId(wId);
                            setPreviewSkin(null);
                          }}
                          className={`relative flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border transition-all ${
                            selected
                              ? 'bg-amber-500/15 border-amber-400 text-white'
                              : owned
                                ? 'bg-[#131926] border-white/10 text-slate-200 hover:border-white/25'
                                : 'bg-[#0f141e] border-white/5 text-slate-400 hover:border-amber-400/40'
                          }`}
                        >
                          <WeaponSilhouette
                            id={wId}
                            className={`w-16 h-6 ${selected ? 'text-amber-300' : owned ? 'text-slate-200' : 'text-slate-500'}`}
                          />
                          <div className="font-display text-base font-extrabold leading-none">
                            {spec.shortLabel}
                          </div>
                          <div className="text-[11px] font-mono-hud tabular-nums text-slate-400">
                            {owned ? (
                              <span className="text-emerald-400 font-bold">DESBLOQUEADA</span>
                            ) : (
                              <span className="text-amber-300 font-extrabold">{spec.unlockCost} PTS</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Weapon Visual Stats & Action */}
                  <div className="rounded-xl bg-[#121824] border border-white/10 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-display text-lg font-extrabold text-white leading-none">
                          {selectedWeaponSpec.name}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">
                          {previewWeaponId === 'faca'
                            ? 'GRÁTIS para todos · leve 55 · pesado 85 (MIRAR) · costas 180 = abate · corre mais rápido'
                            : isBazuca
                              ? `1 foguete + ${selectedWeaponSpec.reservePerMatch ?? 3} reserva/partida · ${effReload}s recarga · explosão ${selectedWeaponSpec.blastRadius ?? 6.5}m`
                              : `${effMag} bal · ${effReload}s recarga · ${selectedWeaponSpec.range}m`}
                        </div>
                        {isBazuca && (
                          <div className="text-[10px] text-amber-300/90 mt-0.5">
                            Dano em área com queda por distância · dano próprio reduzido · sem reposição no respawn
                          </div>
                        )}
                      </div>
                      {!weaponUnlocked ? (
                        <button
                          type="button"
                          disabled={pts < selectedWeaponSpec.unlockCost}
                          onClick={() => handleBuyWeapon(previewWeaponId)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-extrabold whitespace-nowrap transition-colors ${
                            pts >= selectedWeaponSpec.unlockCost
                              ? 'bg-amber-400 hover:bg-amber-300 text-black'
                              : 'bg-white/10 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {pts >= selectedWeaponSpec.unlockCost
                            ? `COMPRAR · ${selectedWeaponSpec.unlockCost} PTS`
                            : `FALTA ${selectedWeaponSpec.unlockCost - pts} PTS`}
                        </button>
                      ) : (
                        <span className="flex items-center gap-1 text-xs font-bold text-emerald-400">
                          <Check className="w-3.5 h-3.5" /> PRONTA
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-3 pt-1">
                      <div>
                        <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                          <span>Dano</span>
                          <span className="font-mono-hud tabular-nums text-red-300 font-bold">{effDmg}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full bg-red-500 rounded-full" style={{ width: `${dmgPct}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                          <span>Cadência</span>
                          <span className="font-mono-hud tabular-nums text-amber-300 font-bold">{rpm}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full bg-amber-400 rounded-full" style={{ width: `${rpmPct}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                          <span>Controlo</span>
                          <span className="font-mono-hud tabular-nums text-cyan-300 font-bold">{controlPct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full bg-cyan-400 rounded-full" style={{ width: `${controlPct}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* TAB 2: OPERADOR (Agentes · Farda · Capacete — live 3D update!) */}
              {activeTab === 'operador' && (
                <div className="space-y-3">
                  {/* Sub-selector */}
                  <div className="grid grid-cols-4 gap-1 bg-[#131926] p-1 rounded-lg border border-white/10">
                    {(
                      [
                        { id: 'criar', label: '🎨 Criar grátis' },
                        { id: 'agentes', label: 'Agentes' },
                        { id: 'farda', label: 'Farda' },
                        { id: 'capacete', label: 'Capacete' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setOperatorTab(st.id)}
                        className={`py-1.5 rounded text-xs font-bold transition-colors ${
                          operatorTab === st.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  {/* Criar personagem GRÁTIS (jogador online + bots da equipa) */}
                  {operatorTab === 'criar' && (
                    <div className="space-y-3">
                      <div className="rounded-xl bg-cyan-500/10 border border-cyan-400/40 p-3 text-[11px] leading-relaxed text-cyan-100">
                        <b>Personalização base 100% grátis</b> — sem pontos nem XP. Cria o teu
                        personagem (cor, cara, aspeto, acessório) e ele vai contigo para o
                        online. Armas e extras da loja continuam a custar pontos; o que
                        comprares offline transfere para o online.
                      </div>
                      <div className="grid grid-cols-2 gap-1 bg-[#131926] p-1 rounded-lg border border-white/10">
                        {([
                          { id: 'jogador', label: '🧍 O meu personagem' },
                          { id: 'bots', label: '🤖 Bots da minha equipa' },
                        ] as const).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setCustomTarget(t.id)}
                            className={`py-2 rounded text-xs font-bold ${customTarget === t.id ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'}`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>

                      {customTarget === 'jogador' && (
                        <div>
                          <div className="text-[11px] font-bold tracking-wider text-slate-400 mb-1.5">
                            BASE DO PERSONAGEM ONLINE (grátis = livres; pagos = comprados na loja)
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {Object.values(SOLDIER_CHARACTERS).map((ch) => {
                              const owned = ch.cost === 0 || unlockedChars.includes(ch.id);
                              const active = (loadout.onlineCharacterId ?? loadout.characterId) === ch.id;
                              return (
                                <button
                                  key={ch.id}
                                  type="button"
                                  disabled={!owned}
                                  title={owned ? ch.role : `Extra pago: ${ch.cost} PTS na loja (transfere para o online)`}
                                  onClick={() => onChangeLoadout({ ...loadout, onlineCharacterId: ch.id, characterId: ch.id })}
                                  className={`w-[86px] rounded-xl border p-1.5 text-left ${active ? 'bg-cyan-600/25 border-cyan-400 text-white' : owned ? 'bg-[#131926] border-white/10 text-slate-200' : 'bg-[#0d1220] border-white/5 text-slate-500 opacity-70'}`}
                                >
                                  {ch.image ? (
                                    <img src={ch.image} alt="" loading="lazy" className="w-full h-12 rounded-md object-cover object-top mb-1" />
                                  ) : (
                                    <span className="block w-8 h-8 rounded-full border border-white/25 mb-1" style={{ background: `linear-gradient(135deg, ${ch.swatchCss[0]} 50%, ${ch.swatchCss[1]} 50%)` }} />
                                  )}
                                  <span className="block text-[11px] font-extrabold leading-tight truncate">{ch.name}</span>
                                  <span className={`block text-[9px] font-extrabold ${active ? 'text-emerald-300' : owned ? 'text-cyan-300' : 'text-amber-300'}`}>
                                    {active ? 'ONLINE ATIVO' : owned ? 'GRÁTIS' : `🔒 ${ch.cost} PTS`}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {([
                        { key: 'bodyColor', label: 'Cor do corpo / farda', palette: CUSTOM_COLOR_PALETTE },
                        { key: 'accentColor', label: 'Cor de destaque (colete/luzes)', palette: CUSTOM_COLOR_PALETTE },
                        { key: 'faceColor', label: 'Cor da cara / pele / escamas', palette: CUSTOM_FACE_PALETTE },
                      ] as const).map((row) => (
                        <div key={row.key}>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-[11px] font-bold tracking-wider text-slate-400">{row.label.toUpperCase()}</span>
                            <label className="flex items-center gap-1.5 text-[10px] font-bold text-cyan-300 cursor-pointer">
                              cor livre
                              <input
                                type="color"
                                value={editingAppearance[row.key]}
                                onChange={(e) => setEditingAppearance({ [row.key]: e.target.value })}
                                className="w-9 h-7 rounded cursor-pointer bg-transparent border border-white/25"
                                aria-label={`${row.label} — cor livre`}
                              />
                            </label>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {row.palette.map((c) => (
                              <button
                                key={c}
                                type="button"
                                aria-label={`${row.label} ${c}`}
                                onClick={() => setEditingAppearance({ [row.key]: c })}
                                className={`w-9 h-9 rounded-full border-2 ${editingAppearance[row.key] === c ? 'border-white scale-110' : 'border-white/25'}`}
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </div>
                        </div>
                      ))}

                      {([
                        { key: 'faceStyle', label: 'Cara', options: CUSTOM_FACE_STYLES },
                        { key: 'bodyStyle', label: 'Aspeto do corpo', options: CUSTOM_BODY_STYLES },
                        { key: 'accessory', label: 'Acessório', options: CUSTOM_ACCESSORIES },
                      ] as const).map((row) => (
                        <div key={row.key}>
                          <div className="text-[11px] font-bold tracking-wider text-slate-400 mb-1.5">{row.label.toUpperCase()}</div>
                          <div className="flex flex-wrap gap-1.5">
                            {row.options.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setEditingAppearance({ [row.key]: opt.id } as Partial<CustomAppearance>)}
                                className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border ${editingAppearance[row.key] === opt.id ? 'bg-cyan-600 border-cyan-400 text-white' : 'bg-[#131926] border-white/10 text-slate-300 hover:border-white/30'}`}
                              >
                                {opt.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                      <p className="text-[10px] text-slate-500">
                        A pré-visualização 3D ao lado mostra o resultado ao vivo (roda com o dedo/rato).
                        Os bots aliados usam as cores/cara que escolheres para eles, com acessórios variados.
                      </p>
                    </div>
                  )}

                  {/* Agents */}
                  {operatorTab === 'agentes' && (
                    <div className="grid grid-cols-2 wide:grid-cols-3 gap-2">
                      {Object.values(SOLDIER_CHARACTERS).map((ch) => {
                        const owned = ch.cost === 0 || unlockedChars.includes(ch.id);
                        const equipped = loadout.characterId === ch.id;
                        const inspecting = activeChar === ch.id;
                        const canBuy = pts >= ch.cost;
                        return (
                          <div
                            key={ch.id}
                            className={`flex flex-col justify-between p-2.5 rounded-xl border transition-colors ${
                              inspecting
                                ? 'bg-blue-600/20 border-blue-400 text-white'
                                : 'bg-[#131926] border-white/10 text-slate-200 hover:border-white/25'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewChar(ch.id);
                                if (owned) {
                                  setPreviewChar(null);
                                  onChangeLoadout({ ...loadout, characterId: ch.id });
                                }
                              }}
                              className="flex flex-col items-center text-center gap-1.5 w-full"
                            >
                              {ch.image ? (
                                <img src={ch.image} alt={ch.name} loading="lazy" className="w-full h-20 rounded-lg object-cover object-top border border-white/25" />
                              ) : (
                                <div className="w-10 h-10 rounded-full border-2 border-white/25 overflow-hidden flex">
                                  <span className="flex-1" style={{ backgroundColor: ch.swatchCss[0] }} />
                                  <span className="w-3.5" style={{ backgroundColor: ch.swatchCss[1] }} />
                                </div>
                              )}
                              <div className="font-display text-sm font-extrabold leading-tight">
                                {ch.name}
                              </div>
                              <div className="text-[10px] text-slate-400">{ch.callsign}</div>
                            </button>
                            <div className="mt-2 pt-1.5 border-t border-white/10 text-center">
                              {equipped ? (
                                <span className="text-[10px] font-extrabold text-emerald-400">ATIVO</span>
                              ) : owned ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewChar(null);
                                    onChangeLoadout({ ...loadout, characterId: ch.id });
                                  }}
                                  className="w-full py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold"
                                >
                                  EQUIPAR
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canBuy}
                                  onClick={() => {
                                    setPreviewChar(null);
                                    onChangeLoadout({
                                      ...loadout,
                                      tacticalPoints: pts - ch.cost,
                                      unlockedCharacters: Array.from(new Set([...unlockedChars, ch.id])),
                                      characterId: ch.id,
                                    });
                                  }}
                                  className={`w-full py-1 rounded text-[10px] font-extrabold font-mono-hud ${
                                    canBuy
                                      ? 'bg-amber-400 hover:bg-amber-300 text-black'
                                      : 'bg-white/5 text-slate-500 cursor-not-allowed'
                                  }`}
                                >
                                  {ch.cost} PTS
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Outfits */}
                  {operatorTab === 'farda' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {Object.values(OUTFIT_STYLES).filter((of) => !of.onlineOnly).map((of) => {
                        const owned = of.cost === 0 || unlockedOutfits.includes(of.id);
                        const equipped = loadout.outfitStyle === of.id;
                        const inspecting = activeOutfit === of.id;
                        const canBuy = pts >= of.cost;
                        return (
                          <div
                            key={of.id}
                            className={`flex flex-col justify-between p-3 rounded-xl border transition-colors ${
                              inspecting
                                ? 'bg-blue-600/20 border-blue-400 text-white'
                                : 'bg-[#131926] border-white/10 text-slate-200 hover:border-white/25'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewOutfit(of.id);
                                if (owned) {
                                  setPreviewOutfit(null);
                                  onChangeLoadout({ ...loadout, outfitStyle: of.id });
                                }
                              }}
                              className="text-left space-y-1 w-full"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-display text-base font-extrabold leading-tight">
                                  {of.name}
                                </span>
                                {!owned && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                              </div>
                            </button>
                            <div className="mt-2.5">
                              {equipped ? (
                                <span className="text-[10px] font-extrabold text-emerald-400">VESTIDA</span>
                              ) : owned ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewOutfit(null);
                                    onChangeLoadout({ ...loadout, outfitStyle: of.id });
                                  }}
                                  className="w-full py-1.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold"
                                >
                                  VESTIR
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canBuy}
                                  onClick={() => {
                                    setPreviewOutfit(null);
                                    onChangeLoadout({
                                      ...loadout,
                                      tacticalPoints: pts - of.cost,
                                      unlockedOutfits: Array.from(new Set([...unlockedOutfits, of.id])),
                                      outfitStyle: of.id,
                                    });
                                  }}
                                  className={`w-full py-1.5 rounded text-[10px] font-extrabold font-mono-hud ${
                                    canBuy
                                      ? 'bg-amber-400 hover:bg-amber-300 text-black'
                                      : 'bg-white/5 text-slate-500 cursor-not-allowed'
                                  }`}
                                >
                                  COMPRAR · {of.cost} PTS
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Headgear */}
                  {operatorTab === 'capacete' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {Object.values(HEADGEAR_STYLES).filter((hg) => !hg.onlineOnly).map((hg) => {
                        const owned = hg.cost === 0 || unlockedHeadgear.includes(hg.id);
                        const equipped = loadout.headgearId === hg.id;
                        const inspecting = activeHeadgear === hg.id;
                        const canBuy = pts >= hg.cost;
                        return (
                          <div
                            key={hg.id}
                            className={`flex flex-col justify-between p-3 rounded-xl border transition-colors ${
                              inspecting
                                ? 'bg-blue-600/20 border-blue-400 text-white'
                                : 'bg-[#131926] border-white/10 text-slate-200 hover:border-white/25'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewHeadgear(hg.id);
                                if (owned) {
                                  setPreviewHeadgear(null);
                                  onChangeLoadout({ ...loadout, headgearId: hg.id });
                                }
                              }}
                              className="text-left flex items-center justify-between gap-2 w-full"
                            >
                              <span className="font-display text-base font-extrabold leading-tight">
                                {hg.name}
                              </span>
                              {!owned && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                            </button>
                            <div className="mt-2.5">
                              {equipped ? (
                                <span className="text-[10px] font-extrabold text-emerald-400">ATIVO</span>
                              ) : owned ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewHeadgear(null);
                                    onChangeLoadout({ ...loadout, headgearId: hg.id });
                                  }}
                                  className="w-full py-1.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold"
                                >
                                  EQUIPAR
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canBuy}
                                  onClick={() => {
                                    setPreviewHeadgear(null);
                                    onChangeLoadout({
                                      ...loadout,
                                      tacticalPoints: pts - hg.cost,
                                      unlockedHeadgear: Array.from(new Set([...unlockedHeadgear, hg.id])),
                                      headgearId: hg.id,
                                    });
                                  }}
                                  className={`w-full py-1.5 rounded text-[10px] font-extrabold font-mono-hud ${
                                    canBuy
                                      ? 'bg-amber-400 hover:bg-amber-300 text-black'
                                      : 'bg-white/5 text-slate-500 cursor-not-allowed'
                                  }`}
                                >
                                  COMPRAR · {hg.cost} PTS
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: SKINS & CAMUFLAGEM (Compact Visual Swatches) */}
              {activeTab === 'skins' && (
                <div className="space-y-4">
                  {/* Weapon Skin Section */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-bold tracking-wider text-amber-300">
                        SKIN DA ARMA
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {WEAPON_ORDER.map((wId) => (
                          <button
                            key={wId}
                            type="button"
                            onClick={() => {
                              setPreviewWeaponId(wId);
                              setPreviewSkin(null);
                              setFocusMode('weapon');
                            }}
                            className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                              previewWeaponId === wId
                                ? 'bg-amber-400 text-black'
                                : 'bg-white/10 text-slate-300 hover:text-white'
                            }`}
                          >
                            {WEAPONS[wId].shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 wide:grid-cols-4 gap-2">
                      {Object.values(WEAPON_SKINS).filter((s) => !s.onlineOnly).map((s) => {
                        const owned = s.cost === 0 || unlockedSkins.includes(s.id);
                        const equipped = equippedSkin === s.id;
                        const inspecting = activeSkin === s.id;
                        const canBuy = pts >= s.cost;
                        return (
                          <div
                            key={s.id}
                            className={`flex flex-col justify-between p-2 rounded-xl border transition-colors ${
                              inspecting
                                ? 'bg-amber-500/15 border-amber-400 text-white'
                                : 'bg-[#131926] border-white/10 text-slate-200 hover:border-white/25'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setFocusMode('weapon');
                                setPreviewSkin(s.id);
                                if (owned) {
                                  setPreviewSkin(null);
                                  onChangeLoadout({ ...loadout, [skinField]: s.id });
                                }
                              }}
                              className="w-full space-y-1.5 text-center"
                            >
                              <div
                                className="w-full h-5 rounded-md border border-white/20"
                                style={{
                                  background: `linear-gradient(110deg, ${s.swatchCss[0]} 65%, ${s.swatchCss[1]} 100%)`,
                                }}
                              />
                              <div className="text-[11px] font-bold truncate">{s.name}</div>
                            </button>
                            <div className="mt-1.5">
                              {equipped ? (
                                <div className="text-center text-[9.5px] font-extrabold text-emerald-400">
                                  ATIVA
                                </div>
                              ) : owned ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewSkin(null);
                                    onChangeLoadout({ ...loadout, [skinField]: s.id });
                                  }}
                                  className="w-full py-1 rounded bg-white/10 hover:bg-white/20 text-[9.5px] font-bold"
                                >
                                  USAR
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canBuy}
                                  onClick={() => {
                                    setPreviewSkin(null);
                                    onChangeLoadout({
                                      ...loadout,
                                      tacticalPoints: pts - s.cost,
                                      unlockedSkins: Array.from(new Set([...unlockedSkins, s.id])),
                                      [skinField]: s.id,
                                    });
                                  }}
                                  className={`w-full py-1 rounded text-[9.5px] font-extrabold font-mono-hud ${
                                    canBuy
                                      ? 'bg-amber-400 hover:bg-amber-300 text-black'
                                      : 'bg-white/5 text-slate-500 cursor-not-allowed'
                                  }`}
                                >
                                  {s.cost} PTS
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Soldier Camo Section */}
                  <div className="pt-2 border-t border-white/10">
                    <div className="text-xs font-bold tracking-wider text-cyan-300 mb-2">
                      COR DA FARDA
                    </div>
                    <div className="grid grid-cols-2 wide:grid-cols-4 gap-2">
                      {Object.values(SOLDIER_CAMOS).filter((c) => !c.onlineOnly).map((c) => {
                        const owned = c.cost === 0 || unlockedCamos.includes(c.id);
                        const equipped = loadout.soldierCamo === c.id;
                        const inspecting = activeCamo === c.id;
                        const canBuy = pts >= c.cost;
                        return (
                          <div
                            key={c.id}
                            className={`flex flex-col justify-between p-2 rounded-xl border transition-colors ${
                              inspecting
                                ? 'bg-blue-600/20 border-blue-400 text-white'
                                : 'bg-[#131926] border-white/10 text-slate-200 hover:border-white/25'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setFocusMode('full');
                                setPreviewCamo(c.id);
                                if (owned) {
                                  setPreviewCamo(null);
                                  onChangeLoadout({ ...loadout, soldierCamo: c.id });
                                }
                              }}
                              className="w-full space-y-1.5 text-center"
                            >
                              <div className="w-full h-5 rounded-md overflow-hidden flex border border-white/20">
                                {c.swatchCss.map((hex, i) => (
                                  <span key={i} className="flex-1 h-full" style={{ backgroundColor: hex }} />
                                ))}
                              </div>
                              <div className="text-[11px] font-bold truncate">{c.name}</div>
                            </button>
                            <div className="mt-1.5">
                              {equipped ? (
                                <div className="text-center text-[9.5px] font-extrabold text-emerald-400">
                                  ATIVA
                                </div>
                              ) : owned ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewCamo(null);
                                    onChangeLoadout({ ...loadout, soldierCamo: c.id });
                                  }}
                                  className="w-full py-1 rounded bg-white/10 hover:bg-white/20 text-[9.5px] font-bold"
                                >
                                  USAR
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canBuy}
                                  onClick={() => {
                                    setPreviewCamo(null);
                                    onChangeLoadout({
                                      ...loadout,
                                      tacticalPoints: pts - c.cost,
                                      unlockedCamos: Array.from(new Set([...unlockedCamos, c.id])),
                                      soldierCamo: c.id,
                                    });
                                  }}
                                  className={`w-full py-1 rounded text-[9.5px] font-extrabold font-mono-hud ${
                                    canBuy
                                      ? 'bg-amber-400 hover:bg-amber-300 text-black'
                                      : 'bg-white/5 text-slate-500 cursor-not-allowed'
                                  }`}
                                >
                                  {c.cost} PTS
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: MELHORIAS (Compact Perk Tiles, Live 3D Attachments) */}
              {activeTab === 'melhorias' && (
                <div className="space-y-3.5">
                  {(
                    [
                      { slot: 'barrel', title: 'Cano', options: ATTACHMENTS_CATALOG.barrel },
                      { slot: 'optic', title: 'Ótica', options: ATTACHMENTS_CATALOG.optic },
                      { slot: 'magazine', title: 'Carregador', options: ATTACHMENTS_CATALOG.magazine },
                      { slot: 'grip', title: 'Punho', options: ATTACHMENTS_CATALOG.grip },
                    ] as const
                  ).map((group) => (
                    <div key={group.slot}>
                      <div className="text-[11px] font-bold tracking-wider text-slate-400 mb-1.5">
                        {group.title}
                      </div>
                      <div className="grid grid-cols-1 wide:grid-cols-3 gap-2">
                        {group.options.map((opt) => {
                          const currentId = loadout.attachments?.[group.slot] ?? 'padrao';
                          const isEquipped = currentId === opt.id;
                          const unlockKey = `${group.slot}:${opt.id}`;
                          const unlocked = opt.cost === 0 || unlockedAttachments.includes(unlockKey);
                          const canAfford = pts >= opt.cost;

                          const handlePick = () => {
                            if (unlocked) {
                              onChangeLoadout({
                                ...loadout,
                                attachments: {
                                  ...loadout.attachments,
                                  [group.slot]: opt.id as
                                    | BarrelAttachmentId
                                    | OpticAttachmentId
                                    | MagAttachmentId
                                    | GripAttachmentId,
                                },
                              });
                            } else if (canAfford) {
                              onChangeLoadout({
                                ...loadout,
                                tacticalPoints: pts - opt.cost,
                                unlockedAttachments: [...unlockedAttachments, unlockKey],
                                attachments: {
                                  ...loadout.attachments,
                                  [group.slot]: opt.id as
                                    | BarrelAttachmentId
                                    | OpticAttachmentId
                                    | MagAttachmentId
                                    | GripAttachmentId,
                                },
                              });
                            }
                          };

                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={!unlocked && !canAfford}
                              onClick={handlePick}
                              className={`flex flex-col justify-between p-2.5 rounded-xl border text-left transition-colors ${
                                isEquipped
                                  ? 'bg-emerald-500/20 border-emerald-400 text-white'
                                  : unlocked
                                    ? 'bg-[#131926] border-white/10 text-slate-200 hover:border-white/25'
                                    : canAfford
                                      ? 'bg-[#161c2c] border-amber-400/50 text-slate-100 hover:bg-amber-500/15'
                                      : 'bg-[#0f141e] border-white/5 text-slate-500 opacity-60 cursor-not-allowed'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-bold leading-tight">{opt.name}</span>
                                <span
                                  className={`text-[9.5px] font-extrabold font-mono-hud shrink-0 ${
                                    isEquipped
                                      ? 'text-emerald-400'
                                      : unlocked
                                        ? 'text-slate-400'
                                        : canAfford
                                          ? 'text-amber-300'
                                          : 'text-slate-500'
                                  }`}
                                >
                                  {isEquipped ? 'ATIVO' : unlocked ? 'USAR' : `${opt.cost} PTS`}
                                </span>
                              </div>
                              <div className="text-[10px] font-semibold text-cyan-300 mt-1">
                                {opt.perk}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {/* TAB ONLINE: mais itens, preços +18%, transferência do offline */}
              {activeTab === 'online' && (
                <div className="space-y-3">
                  <div className="rounded-xl bg-amber-500/10 border border-amber-400/40 p-3 text-[11px] leading-relaxed text-amber-100">
                    <b>Loja online:</b> tem <b>mais itens</b> (exclusivos 🌐) e os preços são
                    <b> um pouco mais caros (+18%)</b> do que offline — mas o online paga
                    <b> +25% de PTS/XP</b> por abate/assistência/fim de partida, por isso o
                    progresso nunca fica impossível em nenhum dos modos. Personagem e
                    personalização base são <b>grátis</b>; extras pagam-se com pontos/XP.
                    Tudo o que já compraste <b>offline transfere para o online</b> sem pagar outra vez.
                  </div>
                  {([
                    {
                      title: 'ARMAS (extras pagos)',
                      items: WEAPON_ORDER.filter((w) => WEAPONS[w].unlockCost > 0).map((w) => ({
                        key: `w-${w}`, name: WEAPONS[w].name, cost: WEAPONS[w].unlockCost,
                        owned: unlockedWeapons.includes(w), exclusive: false,
                        buy: () => onChangeLoadout({ ...loadout, tacticalPoints: pts - onlinePrice(WEAPONS[w].unlockCost), unlockedWeapons: Array.from(new Set([...unlockedWeapons, w])) }),
                      })),
                    },
                    {
                      title: 'OPERADORES (extras pagos)',
                      items: Object.values(SOLDIER_CHARACTERS).filter((c) => c.cost > 0).map((c) => ({
                        key: `c-${c.id}`, name: c.name, cost: c.cost,
                        owned: unlockedChars.includes(c.id), exclusive: false,
                        buy: () => onChangeLoadout({ ...loadout, tacticalPoints: pts - onlinePrice(c.cost), unlockedCharacters: Array.from(new Set([...unlockedChars, c.id])), onlineCharacterId: c.id }),
                      })),
                    },
                    {
                      title: 'FARDAS + CAPACETES (inclui exclusivos online)',
                      items: [
                        ...Object.values(OUTFIT_STYLES).filter((o) => o.cost > 0).map((o) => ({
                          key: `o-${o.id}`, name: o.name, cost: o.cost, owned: unlockedOutfits.includes(o.id), exclusive: Boolean(o.onlineOnly),
                          buy: () => onChangeLoadout({ ...loadout, tacticalPoints: pts - onlinePrice(o.cost), unlockedOutfits: Array.from(new Set([...unlockedOutfits, o.id])), outfitStyle: o.id }),
                        })),
                        ...Object.values(HEADGEAR_STYLES).filter((h) => h.cost > 0).map((h) => ({
                          key: `h-${h.id}`, name: h.name, cost: h.cost, owned: unlockedHeadgear.includes(h.id), exclusive: Boolean(h.onlineOnly),
                          buy: () => onChangeLoadout({ ...loadout, tacticalPoints: pts - onlinePrice(h.cost), unlockedHeadgear: Array.from(new Set([...unlockedHeadgear, h.id])), headgearId: h.id }),
                        })),
                      ],
                    },
                    {
                      title: 'CAMUFLAGENS + SKINS (inclui exclusivos online)',
                      items: [
                        ...Object.values(SOLDIER_CAMOS).filter((c) => c.cost > 0).map((c) => ({
                          key: `cm-${c.id}`, name: c.name, cost: c.cost, owned: unlockedCamos.includes(c.id), exclusive: Boolean(c.onlineOnly),
                          buy: () => onChangeLoadout({ ...loadout, tacticalPoints: pts - onlinePrice(c.cost), unlockedCamos: Array.from(new Set([...unlockedCamos, c.id])), soldierCamo: c.id }),
                        })),
                        ...Object.values(WEAPON_SKINS).filter((sk) => sk.cost > 0).map((sk) => ({
                          key: `sk-${sk.id}`, name: `Skin ${sk.name}`, cost: sk.cost, owned: unlockedSkins.includes(sk.id), exclusive: Boolean(sk.onlineOnly),
                          buy: () => onChangeLoadout({ ...loadout, tacticalPoints: pts - onlinePrice(sk.cost), unlockedSkins: Array.from(new Set([...unlockedSkins, sk.id])) }),
                        })),
                      ],
                    },
                  ]).map((group) => (
                    <div key={group.title}>
                      <div className="text-[11px] font-bold tracking-wider text-slate-400 mb-1.5">{group.title}</div>
                      <div className="grid grid-cols-1 wide:grid-cols-2 gap-1.5">
                        {group.items.map((item) => {
                          const price = onlinePrice(item.cost);
                          const canBuy = pts >= price;
                          return (
                            <div key={item.key} className="flex items-center justify-between gap-2 rounded-xl bg-[#131926] border border-white/10 px-3 py-2">
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">
                                  {item.exclusive ? '🌐 ' : ''}{item.name}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {item.owned ? 'Já é teu — transferido ✓' : item.exclusive ? 'Exclusivo da loja online' : `Offline: ${item.cost} PTS`}
                                </div>
                              </div>
                              {item.owned ? (
                                <span className="shrink-0 text-[10px] font-extrabold text-emerald-400">TRANSFERIDO ✓</span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canBuy}
                                  onClick={item.buy}
                                  className={`shrink-0 px-2.5 py-2 rounded-lg text-[10px] font-extrabold font-mono-hud ${canBuy ? 'bg-amber-400 hover:bg-amber-300 text-black' : 'bg-white/5 text-slate-500 cursor-not-allowed'}`}
                                >
                                  {price} PTS
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
