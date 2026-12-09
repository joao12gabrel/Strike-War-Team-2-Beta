#!/usr/bin/env python3
"""
Strike War Team 2 Beta — variantes de personagens/facções sobre o soldado Blender.

Obra própria do projeto (sem assets externos). Cada operador (11) e facção
(3) é uma variante leve da base aprovada (docs/blender/soldado-tatico.blend):
peças extra procedurais (equipamento/cabeça/arma), paleta, escala de
silhueta e peças da base a esconder (ex.: capacete+NVG quando há boina/boné/
capuz). Sem malhas pesadas nem ficheiros por personagem.

Gera:
  - docs/blender/variantes.blend       (base + coleção de peças extra por
                                        variante, escondidas no render;
                                        ativar uma coleção para pré-visualizar)
  - docs/blender/variantes.json        (dados intermédios p/ previews)
  - src/game/blenderSoldierVariants.ts (dados leves para a web)

Uso (a partir da raiz do repositório):
  blender -b --python docs/blender/criar_variantes.py

Espaço Three.js (ver _comum.py): Y cima, frente +Z, pés y=0, ~1,85 m.
accent/skin espelham src/game/customization.ts (manter em sincronia);
na web o tom de pele vem de SOLDIER_CHARACTERS e o accent do chamador.
"""

import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from _comum import add_part, collection, estimate_triangles, material, part, ts_part  # noqa: E402
import criar_soldado  # noqa: E402  (base aprovada; só build_soldier/ROLES)

D = math.radians
# Arma da base: eixo e rotações (ver soldado-tatico.json)
ARMA_ROT = (0.1049, 0.7109, 0.0)
ARMA_CIL = (1.119, 0.5778, -0.8863)
PONTA = (0.3231, 1.2647, 0.6784)
EIXO = (0.652, -0.105, 0.758)


def ao_longo(dist, base=PONTA):
    return tuple(base[i] + EIXO[i] * dist for i in range(3))


# ---------------------------------------------------------------------------
# Peças de equipamento reutilizáveis (prefixo var_ = extra da variante)
# ---------------------------------------------------------------------------
def boina(cor):
    return [
        part("var_boina", "sphere", "uniformDark", (0.018, 1.745, -0.005),
             (0.118, 0.045, 0.122), rotation=(D(4), 0, D(-9)), color=cor),
        part("var_boina_banda", "cylinder", "strap", (0, 1.712, -0.002),
             (0.102, 0.104, 0.035)),
        part("var_boina_insignia", "box", "accent", (0.055, 1.735, 0.098),
             (0.035, 0.04, 0.012), rotation=(D(-18), D(24), 0)),
    ]


def bone(cor=None):
    return [
        part("var_bone_copa", "sphere", "uniform", (0, 1.715, -0.012),
             (0.104, 0.075, 0.11), color=cor),
        part("var_bone_pala", "box", "uniformDark", (0, 1.685, 0.145),
             (0.15, 0.014, 0.11), rotation=(D(7), 0, 0), bevel=0.006, color=cor),
        part("var_bone_patch", "box", "accent", (0, 1.728, 0.093),
             (0.055, 0.035, 0.012), rotation=(D(-24), 0, 0)),
        part("var_headset_esq", "sphere", "pad", (0.108, 1.625, -0.005), (0.03, 0.055, 0.05)),
        part("var_headset_dir", "sphere", "pad", (-0.108, 1.625, -0.005), (0.03, 0.055, 0.05)),
        part("var_headset_micro", "cylinder", "metalDark", (0.085, 1.585, 0.075),
             (0.007, 0.007, 0.13), rotation=(D(62), 0, D(38))),
    ]


def capuz(cor):
    return [
        part("var_capuz", "sphere", "uniformDark", (0, 1.665, -0.045),
             (0.128, 0.145, 0.13), color=cor),
        part("var_capuz_aba", "cylinder", "uniformDark", (0, 1.545, -0.02),
             (0.125, 0.155, 0.09), color=cor),
        part("var_capuz_cordao_esq", "cylinder", "strap", (0.055, 1.5, 0.085),
             (0.006, 0.006, 0.11), rotation=(D(10), 0, D(-6))),
        part("var_capuz_cordao_dir", "cylinder", "strap", (-0.055, 1.5, 0.085),
             (0.006, 0.006, 0.11), rotation=(D(10), 0, D(6))),
    ]


def mascara(cor=0x23272E):
    return [
        part("var_mascara", "box", "metalDark", (0, 1.6, 0.085),
             (0.15, 0.17, 0.07), rotation=(D(6), 0, 0), bevel=0.03, color=cor),
        part("var_mascara_filtro_esq", "cylinder", "metal", (0.052, 1.555, 0.125),
             (0.026, 0.026, 0.035), rotation=(D(90), 0, 0)),
        part("var_mascara_filtro_dir", "cylinder", "metal", (-0.052, 1.555, 0.125),
             (0.026, 0.026, 0.035), rotation=(D(90), 0, 0)),
        part("var_mascara_risco", "box", "accent", (0, 1.645, 0.122),
             (0.018, 0.07, 0.012)),
    ]


def visor(cor_lente=None):
    return [
        part("var_visor_banda", "box", "visor", (0, 1.672, 0.1),
             (0.185, 0.062, 0.055), bevel=0.02),
        part("var_visor_lente", "box", "lens", (0, 1.672, 0.13),
             (0.165, 0.04, 0.014), bevel=0.006, color=cor_lente),
        part("var_visor_lateral_esq", "box", "metalDark", (0.115, 1.672, 0.03),
             (0.03, 0.05, 0.12), bevel=0.008),
        part("var_visor_lateral_dir", "box", "metalDark", (-0.115, 1.672, 0.03),
             (0.03, 0.05, 0.12), bevel=0.008),
    ]


def ombreiras_grandes(cor=None):
    out = []
    for lado, s in (("esq", 1), ("dir", -1)):
        out += [
            part(f"var_ombreira_{lado}", "box", "pad", (0.262 * s, 1.5, 0),
                 (0.17, 0.09, 0.2), rotation=(0, 0, D(-8 * s)), bevel=0.03, color=cor),
            part(f"var_ombreira_placa_{lado}", "box", "metal", (0.285 * s, 1.455, 0),
                 (0.15, 0.05, 0.17), rotation=(0, 0, D(-8 * s)), bevel=0.02, color=cor),
            part(f"var_ombreira_risco_{lado}", "box", "accent", (0.3 * s, 1.525, 0.06),
                 (0.1, 0.018, 0.03), rotation=(0, 0, D(-8 * s))),
        ]
    return out


def placa_peito(cor=None):
    return [
        part("var_placa_peito", "box", "pad", (0, 1.335, 0.2),
             (0.3, 0.3, 0.045), bevel=0.03, color=cor),
        part("var_placa_peito_risco", "box", "accent", (0, 1.44, 0.226),
             (0.2, 0.025, 0.012)),
        part("var_placa_abdomen", "box", "pad", (0, 1.13, 0.175),
             (0.26, 0.16, 0.04), bevel=0.025, color=cor),
    ]


def bandoleira():
    out = [part("var_bandoleira", "box", "strap", (0.01, 1.3, 0.205),
                (0.09, 0.44, 0.03), rotation=(0, 0, D(38)), bevel=0.01)]
    for i in range(4):
        t = -0.15 + i * 0.1
        out.append(part(f"var_cartucho_{i+1}", "cylinder", "metal",
                        (0.01 - math.sin(D(38)) * t, 1.3 + math.cos(D(38)) * t, 0.228),
                        (0.013, 0.013, 0.055), rotation=(0, 0, D(38)), color=0xC8A24A))
    return out


def arma_longa(mira_grande=True):
    """Cano estendido + mira telescópica + bipé (sniper/marksman)."""
    out = [
        part("var_cano_longo", "cylinder", "metalDark", ao_longo(0.14),
             (0.011, 0.012, 0.3), rotation=ARMA_CIL),
        part("var_freio_boca", "cylinder", "metal", ao_longo(0.3),
             (0.02, 0.02, 0.055), rotation=ARMA_CIL),
    ]
    if mira_grande:
        out += [
            part("var_mira_tubo", "cylinder", "metalDark", (0.062, 1.425, 0.375),
                 (0.03, 0.034, 0.17), rotation=ARMA_CIL),
            part("var_mira_objetiva", "cylinder", "metalDark", (0.1, 1.419, 0.42),
                 (0.042, 0.036, 0.05), rotation=ARMA_CIL),
            part("var_mira_lente", "sphere", "lens", (0.118, 1.416, 0.44),
                 (0.03, 0.03, 0.012)),
            part("var_mira_torre", "cylinder", "metal", (0.055, 1.465, 0.365),
                 (0.018, 0.018, 0.035)),
        ]
    for lado, s in (("esq", 1), ("dir", -1)):
        out.append(part(f"var_bipe_{lado}", "cylinder", "metalDark",
                        (0.24 + 0.045 * s, 1.14, 0.66), (0.008, 0.008, 0.24),
                        rotation=(D(18), 0, D(24 * s))))
    return out


def supressor():
    return [
        part("var_supressor", "cylinder", "metalDark", ao_longo(0.09),
             (0.026, 0.026, 0.19), rotation=ARMA_CIL),
        part("var_supressor_anel", "cylinder", "accent", ao_longo(0.155),
             (0.028, 0.028, 0.02), rotation=ARMA_CIL),
    ]


def cruz_medica():
    branco, vermelho = 0xF3F4F6, 0xDC2626
    return [
        part("var_cruz_placa_peito", "box", "accent", (-0.095, 1.36, 0.2),
             (0.11, 0.11, 0.018), bevel=0.01, color=branco),
        part("var_cruz_peito_v", "box", "accent", (-0.095, 1.36, 0.212),
             (0.032, 0.085, 0.01), color=vermelho),
        part("var_cruz_peito_h", "box", "accent", (-0.095, 1.36, 0.212),
             (0.085, 0.032, 0.01), color=vermelho),
        part("var_cruz_placa_costas", "box", "accent", (0, 1.32, -0.425),
             (0.2, 0.2, 0.018), bevel=0.015, color=branco),
        part("var_cruz_costas_v", "box", "accent", (0, 1.32, -0.438),
             (0.055, 0.15, 0.01), color=vermelho),
        part("var_cruz_costas_h", "box", "accent", (0, 1.32, -0.438),
             (0.15, 0.055, 0.01), color=vermelho),
        part("var_bolsa_medica", "box", "pouch", (0.24, 1.05, -0.05),
             (0.09, 0.2, 0.16), bevel=0.03, color=branco),
        part("var_bolsa_medica_cruz", "box", "accent", (0.29, 1.08, -0.05),
             (0.012, 0.09, 0.032), color=vermelho),
    ]


def antena_alta():
    return [
        part("var_antena_base", "box", "metalDark", (-0.16, 1.52, -0.3),
             (0.05, 0.09, 0.05), bevel=0.01),
        part("var_antena", "cylinder", "metalDark", (-0.16, 1.82, -0.3),
             (0.003, 0.005, 0.55)),
        part("var_antena_ponta", "sphere", "lens", (-0.16, 2.1, -0.3),
             (0.012, 0.012, 0.012)),
    ]


def tiras_ghillie():
    out = []
    for i, (x, y, z, rz) in enumerate([
            (0.24, 1.5, -0.05, -25), (0.29, 1.42, -0.1, -40), (-0.24, 1.5, -0.05, 25),
            (-0.29, 1.42, -0.1, 40), (0.12, 1.56, -0.28, -15), (-0.12, 1.56, -0.28, 15),
            (0.2, 1.3, -0.4, -20), (-0.2, 1.3, -0.4, 20)]):
        out.append(part(f"var_ghillie_{i+1}", "box", "pouch", (x, y, z),
                        (0.035, 0.16, 0.012), rotation=(D(12), 0, D(rz)),
                        color=0x4A5D3A if i % 2 else 0x5C6B45))
    return out


def tambor_municoes():
    return [
        part("var_tambor", "cylinder", "metalDark", (0.045, 1.13, 0.345),
             (0.085, 0.085, 0.055), rotation=(D(90), D(41), 0)),
        part("var_tambor_tampa", "cylinder", "accent", (0.045, 1.13, 0.375),
             (0.05, 0.05, 0.012), rotation=(D(90), D(41), 0)),
        part("var_caixa_municoes_costas", "box", "backpack", (0, 1.02, -0.42),
             (0.3, 0.18, 0.1), bevel=0.02),
    ]


def ferramenta_breach():
    return [
        part("var_pe_de_cabra", "cylinder", "metal", (0.17, 1.28, -0.42),
             (0.014, 0.014, 0.5), rotation=(0, 0, D(14))),
        part("var_pe_de_cabra_ponta", "box", "metal", (0.11, 1.52, -0.42),
             (0.09, 0.03, 0.03), rotation=(0, 0, D(-30)), bevel=0.008),
        part("var_carga_breach", "box", "pouch", (-0.15, 1.18, -0.42),
             (0.16, 0.22, 0.05), bevel=0.015),
        part("var_carga_breach_risco", "box", "accent", (-0.15, 1.18, -0.45),
             (0.12, 0.03, 0.012)),
    ]


def distintivos_comando():
    out = [
        part("var_tablet_peito", "box", "metalDark", (0.1, 1.3, 0.205),
             (0.11, 0.15, 0.02), rotation=(D(-8), 0, 0), bevel=0.008),
        part("var_tablet_ecra", "box", "lens", (0.1, 1.3, 0.218),
             (0.09, 0.13, 0.008), rotation=(D(-8), 0, 0)),
    ]
    for i in range(3):
        out.append(part(f"var_divisa_{i+1}", "box", "accent",
                        (-0.115, 1.43 - i * 0.035, 0.2), (0.09, 0.016, 0.012)))
    return out


def placas_cyborg():
    out = [
        part("var_nucleo_peito", "cylinder", "lens", (0, 1.34, 0.215),
             (0.045, 0.045, 0.025), rotation=(D(90), 0, 0)),
        part("var_nucleo_anel", "cylinder", "metal", (0, 1.34, 0.205),
             (0.062, 0.062, 0.02), rotation=(D(90), 0, 0)),
        part("var_aleta_antena", "box", "metalDark", (0, 1.83, -0.06),
             (0.014, 0.11, 0.16), rotation=(D(-14), 0, 0), bevel=0.006),
        part("var_aleta_luz", "box", "lens", (0, 1.86, -0.1),
             (0.018, 0.02, 0.05), rotation=(D(-14), 0, 0)),
    ]
    for lado, s in (("esq", 1), ("dir", -1)):
        out += [
            part(f"var_placa_braco_{lado}", "box", "metal", (0.315 * s, 1.27, 0.05),
                 (0.045, 0.24, 0.14), rotation=(0, 0, D(-10 * s)), bevel=0.015),
            part(f"var_placa_coxa_{lado}", "box", "metal", (0.215 * s, 0.75, 0.03),
                 (0.04, 0.26, 0.15), bevel=0.015),
            part(f"var_luz_braco_{lado}", "box", "lens", (0.34 * s, 1.32, 0.05),
                 (0.012, 0.1, 0.025), rotation=(0, 0, D(-10 * s))),
        ]
    return out


SEM_CAPACETE = ["capacete_", "nvg_"]

# ---------------------------------------------------------------------------
# 11 operadores (ids/accent/skin = src/game/customization.ts)
# ---------------------------------------------------------------------------
PERSONAGENS = {
    "operador_alpha": dict(
        label='Vasco "Alpha" — ASSALTO', accent=0x3B82F6, skin=0xD6A580,
        scale=(1.0, 1.0, 1.0), palette={}, hide=[],
        parts=[
            part("var_bracadeira_esq", "cylinder", "accent", (0.3, 1.33, 0.045),
                 (0.082, 0.082, 0.05), rotation=(D(24), 0, D(-18))),
            part("var_bracadeira_dir", "cylinder", "accent", (-0.305, 1.36, 0.01),
                 (0.082, 0.082, 0.05), rotation=(D(8), 0, D(14))),
            part("var_lanterna_ombro", "box", "metalDark", (0.19, 1.5, 0.12),
                 (0.045, 0.045, 0.07), bevel=0.01),
            part("var_lanterna_ombro_lente", "sphere", "lens", (0.19, 1.5, 0.16),
                 (0.016, 0.016, 0.01)),
        ]),
    "espectro_silva": dict(
        label='Diogo "Espectro" — RECON', accent=0x22C55E, skin=0x8D5B3E,
        scale=(0.96, 1.0, 0.96),
        palette={"uniform": 0x2E3B33, "uniformDark": 0x1F2A24, "vest": 0x27352C,
                 "helmet": 0x2E3B33, "backpack": 0x2A362C},
        hide=SEM_CAPACETE,
        parts=capuz(0x243129) + supressor() + tiras_ghillie() + [
            part("var_oculos_noturnos", "box", "visor", (0, 1.672, 0.105),
                 (0.17, 0.06, 0.06), bevel=0.018),
            part("var_lente_noturna_esq", "sphere", "lens", (0.045, 1.672, 0.14),
                 (0.024, 0.024, 0.012), color=0x4ADE80),
            part("var_lente_noturna_dir", "sphere", "lens", (-0.045, 1.672, 0.14),
                 (0.024, 0.024, 0.012), color=0x4ADE80),
        ]),
    "sentinela_kosta": dict(
        label='Helena "Sentinela" — ATIRADORA', accent=0xF59E0B, skin=0xE8BE9E,
        scale=(0.95, 1.02, 0.95),
        palette={"uniform": 0x4A4234, "vest": 0x3E382C, "helmet": 0x554C3A},
        hide=[],
        parts=visor(0xFBBF24) + arma_longa() + [
            part("var_telmetro", "box", "metalDark", (0.15, 1.66, 0.06),
                 (0.04, 0.07, 0.1), bevel=0.012),
            part("var_telmetro_lente", "sphere", "lens", (0.15, 1.66, 0.115),
                 (0.018, 0.018, 0.01)),
            part("var_bolsa_municao", "box", "pouch", (-0.23, 1.02, 0.1),
                 (0.08, 0.16, 0.12), bevel=0.025),
        ]),
    "nomada_vega": dict(
        label='Mateus "Nómada" — BREACHER', accent=0xEF4444, skin=0x6B422A,
        scale=(1.04, 0.99, 1.04),
        palette={"uniform": 0x4A3630, "vest": 0x3B2C28, "helmet": 0x4A3630},
        hide=SEM_CAPACETE,
        parts=mascara() + placa_peito() + ferramenta_breach() + [
            part("var_cano_curto", "cylinder", "metalDark", ao_longo(0.05),
                 (0.024, 0.026, 0.12), rotation=ARMA_CIL),
        ]),
    "fantasma_zero": dict(
        label='Unidade "Zero" — ELITE OPS', accent=0x06B6D4, skin=0x334155,
        scale=(1.05, 1.03, 1.05),
        palette={"uniform": 0x232B36, "uniformDark": 0x171D26, "vest": 0x1C242F,
                 "helmet": 0x2A3442, "pad": 0x39434F, "backpack": 0x1C242F},
        hide=["nvg_"],
        parts=visor(0x22D3EE) + placas_cyborg() + ombreiras_grandes(0x39434F)),
    "falcao_mendes": dict(
        label='Inês "Falcão" — SNIPER', accent=0xA855F7, skin=0xC98D64,
        scale=(0.93, 1.01, 0.93),
        palette={"uniform": 0x3A3F4A, "vest": 0x2F333D},
        hide=SEM_CAPACETE,
        parts=bone(0x2F333D) + arma_longa() + tiras_ghillie()),
    "muralha_rocha": dict(
        label='Rui "Muralha" — SUPORTE', accent=0xF97316, skin=0x7A4B2E,
        scale=(1.13, 1.0, 1.13),
        palette={"uniform": 0x4A4034, "vest": 0x3A332A, "helmet": 0x554A3A},
        hide=[],
        parts=ombreiras_grandes() + placa_peito() + bandoleira() + tambor_municoes()),
    "capitao_ramos": dict(
        label="Capitão Ramos — COMANDO", accent=0x2563EB, skin=0xB07A52,
        scale=(1.0, 1.02, 1.0), palette={}, hide=SEM_CAPACETE,
        parts=boina(0x1E3A5F) + distintivos_comando() + antena_alta()),
    "sargento_lima": dict(
        label="Sargento Lima — ASSALTO PESADO", accent=0xDC2626, skin=0x5C3A26,
        scale=(1.09, 1.0, 1.09),
        palette={"uniform": 0x3D3436, "vest": 0x2E282A, "helmet": 0x3D3436},
        hide=SEM_CAPACETE,
        parts=mascara(0x1C1F24) + ombreiras_grandes() + bandoleira() + placa_peito()),
    "medica_costa": dict(
        label='Marta "Costa" — MÉDICA DE COMBATE', accent=0x10B981, skin=0xE0AC8A,
        scale=(0.94, 0.99, 0.94),
        palette={"uniform": 0x3E4A4A, "vest": 0xE5E7EB, "backpack": 0xE5E7EB,
                 "pouch": 0x9CA3AF},
        hide=SEM_CAPACETE,
        parts=bone(0xE5E7EB) + cruz_medica() + [
            part("var_desfibrilhador", "box", "metalDark", (-0.24, 1.12, -0.18),
                 (0.08, 0.18, 0.14), bevel=0.02),
            part("var_desfibrilhador_luz", "box", "lens", (-0.285, 1.16, -0.18),
                 (0.012, 0.04, 0.06), color=0x34D399),
        ]),
    "atirador_reis": dict(
        label='Tomás "Reis" — MARKSMAN', accent=0xEAB308, skin=0x9C6B4A,
        scale=(0.96, 1.03, 0.96),
        palette={"uniform": 0x44403A, "vest": 0x38342E, "helmet": 0x4E4A42},
        hide=["nvg_"],
        parts=visor(0xFDE047) + arma_longa() + [
            part("var_bolsa_municao", "box", "pouch", (0.23, 1.02, 0.1),
                 (0.08, 0.16, 0.12), bevel=0.025),
            part("var_luva_tiro", "box", "accent", (0.13, 1.225, 0.47),
                 (0.09, 0.06, 0.07), bevel=0.02),
        ]),
}

# ---------------------------------------------------------------------------
# 3 facções (ids/accent = FACTIONS em customization.ts) — somam ao operador
# ---------------------------------------------------------------------------
FACCOES = {
    "humanos": dict(
        label="Humanos — FORÇAS ESPECIAIS", accent=0x3B82F6,
        scale=(1.0, 1.0, 1.0), palette={}, hide=[],
        parts=antena_alta() + [
            part("var_fac_patch_peito", "box", "accent", (0.095, 1.47, 0.19),
                 (0.09, 0.035, 0.012)),
            part("var_fac_radio_peito", "box", "metalDark", (-0.17, 1.42, 0.17),
                 (0.06, 0.1, 0.045), bevel=0.012),
            part("var_fac_radio_luz", "sphere", "lens", (-0.17, 1.455, 0.195),
                 (0.01, 0.01, 0.008), color=0x4ADE80),
        ]),
    "cyborgs": dict(
        label="Cyborgs — UNIDADE CIBERNÉTICA", accent=0x06B6D4,
        scale=(1.04, 1.02, 1.04),
        palette={"uniform": 0x2A3138, "uniformDark": 0x1E242B, "vest": 0x232A31,
                 "helmet": 0x333C45, "pad": 0x3D4650, "backpack": 0x232A31,
                 "skin": 0x8A939C},
        hide=["nvg_"],
        parts=visor(0x22D3EE) + placas_cyborg()),
    "mercenarios": dict(
        label="Mercenários — COMANDO SOMBRA", accent=0xF59E0B,
        scale=(1.07, 1.0, 1.07),
        palette={"uniform": 0x40382E, "uniformDark": 0x2E2820, "vest": 0x352E24,
                 "helmet": 0x40382E, "backpack": 0x352E24},
        hide=[],
        parts=mascara(0x2A241C) + ombreiras_grandes(0x4A4034) + bandoleira()),
}


def variant_json(spec):
    return {
        "label": spec["label"], "accentHex": spec["accent"],
        "skinHex": spec.get("skin"),
        "scale": list(spec["scale"]),
        "palette": {k: v for k, v in spec["palette"].items()},
        "hidePrefixes": list(spec["hide"]),
        "extraParts": spec["parts"],
        "extraTriangles": estimate_triangles(spec["parts"]),
    }


def write_typescript(path):
    def block(name, type_name, specs):
        lines = [f"export const {name}: Record<{type_name}, BlenderSoldierVariant> = {{"]
        for vid, spec in specs.items():
            lines.append(f"  {vid}: {{")
            lines.append(f"    id: '{vid}',")
            lines.append(f"    label: {json.dumps(spec['label'], ensure_ascii=False)},")
            lines.append("    scale: [%s]," % ", ".join(str(v) for v in spec["scale"]))
            pal = ", ".join(f"{k}: 0x{v:06x}" for k, v in spec["palette"].items())
            lines.append(f"    palette: {{ {pal} }}," if pal else "    palette: {},")
            hide = ", ".join(f"'{h}'" for h in spec["hide"])
            lines.append(f"    hidePrefixes: [{hide}],")
            lines.append("    extraParts: [")
            lines += [ts_part(p) for p in spec["parts"]]
            lines.append("    ],")
            lines.append("  },")
        lines.append("};")
        lines.append("")
        return lines

    lines = [
        "/**",
        " * GERADO AUTOMATICAMENTE por docs/blender/criar_variantes.py (Blender 4.2).",
        " * Não editar à mão — alterar o script e voltar a correr:",
        " *   blender -b --python docs/blender/criar_variantes.py",
        " *",
        " * Variantes leves dos 11 operadores e 3 facções sobre o soldado Blender",
        " * base: peças extra procedurais + paleta + escala de silhueta + peças",
        " * da base a esconder. Obra própria, sem assets externos.",
        " */",
        "",
        "import type { BlenderPartRole, BlenderSoldierPart } from './blenderSoldierData';",
        "import type { FactionId, SoldierCharacterId } from './customization';",
        "",
        "/** Parte extra; colorHex fixa a cor (senão vale role/paleta/accent). */",
        "export interface BlenderVariantPart",
        "  extends Omit<BlenderSoldierPart, 'color'> {",
        "  color?: number;",
        "  colorHex?: number;",
        "}",
        "",
        "export interface BlenderSoldierVariant {",
        "  id: string;",
        "  label: string;",
        "  /** Escala de silhueta [x, y, z] aplicada à base+extras. */",
        "  scale: readonly [number, number, number];",
        "  /** Sobrepõe cores por papel (depois da paleta da equipa). */",
        "  palette: Partial<Record<BlenderPartRole, number>>;",
        "  /** Prefixos de nomes de peças da base a omitir (ex.: 'capacete_'). */",
        "  hidePrefixes: readonly string[];",
        "  extraParts: readonly BlenderVariantPart[];",
        "}",
        "",
    ]
    lines += block("BLENDER_CHARACTER_VARIANTS", "SoldierCharacterId", PERSONAGENS)
    lines += block("BLENDER_FACTION_VARIANTS", "FactionId", FACCOES)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    repo_root = os.path.abspath(os.path.join(script_dir, "..", ".."))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"

    # Base aprovada (coleções Corpo/Equipamento/Arma/Preview do script base)
    criar_soldado.build_soldier()
    criar_soldado.build_preview_scene()

    # Uma coleção por variante com as peças extra sobre a base (escondidas
    # no render para o .blend abrir limpo; ativar para pré-visualizar).
    for grupo, specs in (("Personagens", PERSONAGENS), ("Faccoes", FACCOES)):
        parent = collection(grupo)
        for vid, spec in specs.items():
            col = collection(vid, parent)
            col.hide_render = True
            col.hide_viewport = True
            for p in spec["parts"]:
                role = p["role"]
                hex_color = p.get("colorHex", criar_soldado.ROLES[role][0])
                rough, metal = criar_soldado.ROLES[role][1], criar_soldado.ROLES[role][2]
                mat = material(role, hex_color, rough, metal,
                               emission=0.7 if role == "lens" else 0.0)
                add_part(p, col, mat)

    blend_path = os.path.join(script_dir, "variantes.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path, compress=True)

    data = {
        "meta": {"source": "docs/blender/variantes.blend",
                 "characters": len(PERSONAGENS), "factions": len(FACCOES)},
        "characters": {k: variant_json(v) for k, v in PERSONAGENS.items()},
        "factions": {k: variant_json(v) for k, v in FACCOES.items()},
    }
    json_path = os.path.join(script_dir, "variantes.json")
    with open(json_path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)

    ts_path = os.path.join(repo_root, "src", "game", "blenderSoldierVariants.ts")
    write_typescript(ts_path)

    for grupo, specs in (("personagem", PERSONAGENS), ("faccao", FACCOES)):
        for vid, spec in specs.items():
            print(f"[variantes] {grupo} {vid}: extras={len(spec['parts'])} "
                  f"triangulos_extra~{estimate_triangles(spec['parts'])}")
    print(f"[variantes] blend: {blend_path} ({os.path.getsize(blend_path)} bytes)")
    print(f"[variantes] json: {json_path} ({os.path.getsize(json_path)} bytes)")
    print(f"[variantes] ts: {ts_path} ({os.path.getsize(ts_path)} bytes)")


if __name__ == "__main__":
    main()
