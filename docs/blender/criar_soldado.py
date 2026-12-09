#!/usr/bin/env python3
"""
Strike War Team 2 Beta — soldado tático modelado proceduralmente no Blender.

Obra própria do projeto (sem assets externos). Gera:
  - docs/blender/soldado-tatico.blend   (modelo editável, ~1,82 m)
  - docs/blender/soldado-tatico.json    (partes parametrizadas extraídas)
  - src/game/blenderSoldierData.ts      (mesmos dados, prontos para a web)

Uso (a partir da raiz do repositório):
  blender -b --python docs/blender/criar_soldado.py
  blender -b --python docs/blender/criar_soldado.py -- --sem-ts   # só .blend/.json

Convenções:
  - Blender: Z para cima, soldado virado para -Y, esquerda do soldado = +X.
  - Exportação web (Three.js): Y para cima, soldado virado para +Z.
    Conversão: three = (x, z, -y); rotações via M·R·M⁻¹ com a mesma troca.
  - Cada parte é uma primitiva parametrizada (caixa arredondada / cilindro /
    cone / esfera) com nome, papel de cor (role), cor base, posição, rotação
    (Euler XYZ, radianos, espaço Three.js) e tamanho. Nada de malhas pesadas:
    o preview web reconstrói o soldado a partir destes dados (~dezenas de KB).
"""

import json
import math
import os
import sys

import bpy
from mathutils import Euler, Matrix, Vector

# --------------------------------------------------------------------------
# Paleta base (equipa azul; a web troca uniform/vest/helmet/accent por equipa)
# role -> (hex sRGB, roughness, metalness)
# --------------------------------------------------------------------------
ROLES = {
    "uniform":     (0x33557F, 0.92, 0.00),  # farda
    "uniformDark": (0x274263, 0.95, 0.00),  # farda escura / balaclava
    "vest":        (0x2A4A73, 0.90, 0.00),  # colete balístico
    "helmet":      (0x38699E, 0.75, 0.05),  # capacete
    "pouch":       (0x33473A, 0.95, 0.00),  # bolsas (verde-escuro neutro)
    "backpack":    (0x3A5240, 0.95, 0.00),  # mochila
    "pad":         (0x2C313A, 0.85, 0.00),  # joelheiras/cotoveleiras/ombros
    "strap":       (0x171B21, 0.95, 0.00),  # correias/MOLLE
    "skin":        (0xC89878, 0.65, 0.00),
    "glove":       (0x2B2F36, 0.90, 0.00),
    "boot":        (0x3A3128, 0.88, 0.00),
    "sole":        (0x1B1B1D, 0.98, 0.00),
    "polymer":     (0x22262C, 0.70, 0.10),  # arma (polímero)
    "metal":       (0x4B5563, 0.45, 0.75),
    "metalDark":   (0x2A2E35, 0.50, 0.70),
    "visor":       (0x10151C, 0.18, 0.35),  # óculos/visor
    "lens":        (0x7DD3FC, 0.12, 0.20),  # lentes NVG/mira/lanterna
    "accent":      (0x3B82F6, 0.60, 0.05),  # patches/detalhes da equipa
}

PARTS = []          # registos para exportação
COLLECTIONS = {}


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material_for(role):
    name = f"MAT_{role}"
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    hex_color, rough, metal = ROLES[role]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    r, g, b = ((hex_color >> 16) & 255) / 255, ((hex_color >> 8) & 255) / 255, (hex_color & 255) / 255
    bsdf.inputs["Base Color"].default_value = (
        srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    mat.diffuse_color = (r, g, b, 1.0)
    return mat


def collection(name):
    if name not in COLLECTIONS:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
        COLLECTIONS[name] = col
    return COLLECTIONS[name]


def register(obj, kind, role, dims, bevel=0.0, segments=12, ellipse=(1.0, 1.0), group="Corpo"):
    """Guarda os parâmetros da parte e liga o objeto à coleção do grupo."""
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    collection(group).objects.link(obj)
    obj.data.materials.append(material_for(role))
    obj["role"] = role
    obj["kind"] = kind
    PARTS.append({
        "obj": obj, "name": obj.name, "kind": kind, "role": role,
        "dims": dims, "bevel": bevel, "segments": segments, "ellipse": ellipse,
    })
    return obj


def smooth(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = True


# --------------------------------------------------------------------------
# Primitivas (coordenadas Blender: x direita-do-ecrã/esquerda-do-soldado,
# y para trás, z para cima; frente do soldado = -y)
# --------------------------------------------------------------------------
def box(name, role, loc, size, rot_deg=(0, 0, 0), rot_mat=None, bevel=0.012, group="Corpo"):
    bpy.ops.mesh.primitive_cube_add(location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if rot_mat is not None:
        obj.rotation_euler = rot_mat.to_euler("XYZ")
    else:
        obj.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    width = min(bevel, min(size) * 0.42)
    if width > 0.001:
        mod = obj.modifiers.new("Arredondar", "BEVEL")
        mod.width = width
        mod.segments = 2
        mod.limit_method = "ANGLE"
    return register(obj, "box", role, tuple(size), bevel=round(width, 4), group=group)


def sphere(name, role, loc, radii, rot_deg=(0, 0, 0), group="Corpo"):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=14, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = radii
    obj.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    smooth(obj)
    return register(obj, "sphere", role, tuple(radii), segments=12, group=group)


def cylinder(name, role, loc, radius, depth, rot_deg=(0, 0, 0), ellipse=(1.0, 1.0),
             vertices=18, group="Equipamento"):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (ellipse[0], ellipse[1], 1.0)
    obj.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
    smooth(obj)
    return register(obj, "cylinder", role, (radius, radius, depth),
                    segments=12, ellipse=ellipse, group=group)


def limb(name, role, a, b, r_a, r_b, group="Corpo"):
    """Cilindro cónico entre dois pontos (braços, pernas, cano, antena...)."""
    a, b = Vector(a), Vector(b)
    direction = b - a
    length = direction.length
    bpy.ops.mesh.primitive_cone_add(
        vertices=18, radius1=r_a, radius2=r_b, depth=length,
        location=(a + b) / 2)
    obj = bpy.context.active_object
    obj.name = name
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(direction.normalized())
    smooth(obj)
    kind = "cylinder" if abs(r_a - r_b) < 1e-6 else "cone"
    return register(obj, kind, role, (r_a, r_b, length), segments=12, group=group)


# --------------------------------------------------------------------------
# Construção do soldado (pose de alerta, arma em low-ready para a frente)
# --------------------------------------------------------------------------
def build_soldier():
    # ---- Tronco / pelvis -------------------------------------------------
    box("pelvis", "uniform", (0, 0, 0.96), (0.34, 0.22, 0.20), bevel=0.05)
    box("cinto", "strap", (0, 0, 1.045), (0.365, 0.245, 0.07), bevel=0.02, group="Equipamento")
    box("cinto_fivela", "metal", (0, -0.128, 1.045), (0.09, 0.02, 0.05), bevel=0.008, group="Equipamento")
    box("abdomen", "uniform", (0, 0, 1.14), (0.36, 0.23, 0.20), bevel=0.055)
    box("peito", "uniform", (0, 0, 1.31), (0.43, 0.26, 0.28), bevel=0.07)
    box("gola", "uniformDark", (0, 0.01, 1.455), (0.21, 0.19, 0.08), bevel=0.03)
    cylinder("pescoco", "skin", (0, 0, 1.50), 0.052, 0.11, group="Corpo")

    # ---- Cabeça ----------------------------------------------------------
    sphere("cabeca", "skin", (0, -0.008, 1.635), (0.094, 0.104, 0.118))
    box("balaclava", "uniformDark", (0, -0.042, 1.562), (0.135, 0.10, 0.115), bevel=0.04)
    sphere("nariz", "skin", (0, -0.104, 1.628), (0.017, 0.020, 0.024))
    # Óculos táticos + correia
    box("oculos_visor", "visor", (0, -0.088, 1.672), (0.165, 0.045, 0.058), bevel=0.018, group="Equipamento")
    cylinder("oculos_correia", "strap", (0, -0.005, 1.672), 0.104, 0.034,
             ellipse=(1.0, 1.08), group="Equipamento")

    # ---- Capacete (cúpula, aba, banda, pala, trilhos, NVG levantado) ----
    sphere("capacete_cupula", "helmet", (0, 0.004, 1.702), (0.126, 0.137, 0.116), group="Equipamento")
    cylinder("capacete_aba", "helmet", (0, 0.002, 1.662), 0.138, 0.024,
             ellipse=(1.0, 1.09), group="Equipamento")
    cylinder("capacete_banda", "uniformDark", (0, 0.002, 1.648), 0.128, 0.045,
             ellipse=(1.0, 1.08), group="Equipamento")
    box("capacete_pala", "helmet", (0, -0.145, 1.662), (0.14, 0.07, 0.016),
        rot_deg=(-7, 0, 0), bevel=0.007, group="Equipamento")
    for s, lado in ((1, "esq"), (-1, "dir")):
        box(f"capacete_trilho_{lado}", "metalDark", (s * 0.128, -0.01, 1.685),
            (0.022, 0.15, 0.045), bevel=0.008, group="Equipamento")
        sphere(f"protetor_ouvido_{lado}", "pad", (s * 0.112, 0.005, 1.618),
               (0.032, 0.052, 0.058), group="Equipamento")
    box("capacete_patch", "accent", (0.131, -0.055, 1.71), (0.012, 0.07, 0.045),
        bevel=0.005, group="Equipamento")
    # Suporte + óculos de visão noturna levantados (tubos gémeos)
    box("nvg_suporte", "metalDark", (0, -0.132, 1.715), (0.07, 0.035, 0.06),
        bevel=0.01, group="Equipamento")
    box("nvg_ponte", "metalDark", (0, -0.148, 1.752), (0.125, 0.035, 0.035),
        rot_deg=(18, 0, 0), bevel=0.01, group="Equipamento")
    for s, lado in ((1, "esq"), (-1, "dir")):
        limb(f"nvg_tubo_{lado}", "metalDark",
             (s * 0.045, -0.145, 1.745), (s * 0.045, -0.18, 1.828), 0.032, 0.029,
             group="Equipamento")
        sphere(f"nvg_lente_{lado}", "lens", (s * 0.045, -0.183, 1.832),
               (0.016, 0.009, 0.016), group="Equipamento")
    # Lanterna lateral do capacete
    limb("capacete_lanterna", "metalDark", (-0.135, -0.075, 1.69), (-0.135, -0.135, 1.69),
         0.018, 0.020, group="Equipamento")
    sphere("capacete_lanterna_lente", "lens", (-0.135, -0.14, 1.69),
           (0.015, 0.008, 0.015), group="Equipamento")

    # ---- Colete balístico -------------------------------------------------
    box("colete_frente", "vest", (0, -0.148, 1.275), (0.335, 0.075, 0.37), bevel=0.03, group="Equipamento")
    for s, lado in ((1, "esq"), (-1, "dir")):
        box(f"colete_frente_lado_{lado}", "vest", (s * 0.185, -0.112, 1.275),
            (0.11, 0.07, 0.35), rot_deg=(0, 0, -s * 32), bevel=0.028, group="Equipamento")
        box(f"colete_lateral_{lado}", "vest", (s * 0.218, 0.0, 1.20),
            (0.055, 0.24, 0.20), bevel=0.02, group="Equipamento")
        box(f"colete_alca_ombro_{lado}", "strap", (s * 0.13, 0, 1.452),
            (0.10, 0.27, 0.035), bevel=0.012, group="Equipamento")
    box("colete_costas", "vest", (0, 0.148, 1.275), (0.36, 0.075, 0.38), bevel=0.03, group="Equipamento")
    box("colete_protetor_pescoco", "vest", (0, 0.085, 1.472), (0.20, 0.09, 0.09),
        bevel=0.03, group="Equipamento")
    # MOLLE + patch + fita de nome
    for i, z in enumerate((1.415, 1.372, 1.329)):
        box(f"molle_{i + 1}", "strap", (0, -0.19, z), (0.29, 0.016, 0.026),
            bevel=0.006, group="Equipamento")
    box("patch_peito", "accent", (0.095, -0.192, 1.415), (0.085, 0.012, 0.042),
        bevel=0.005, group="Equipamento")
    box("fita_nome", "strap", (-0.085, -0.192, 1.415), (0.11, 0.012, 0.032),
        bevel=0.005, group="Equipamento")
    # Bolsas de carregadores (×3) com abas
    for i, x in enumerate((-0.112, 0.0, 0.112)):
        box(f"bolsa_carregador_{i + 1}", "pouch", (x, -0.205, 1.165),
            (0.095, 0.062, 0.165), bevel=0.02, group="Equipamento")
        box(f"bolsa_carregador_aba_{i + 1}", "strap", (x, -0.208, 1.252),
            (0.10, 0.066, 0.035), bevel=0.012, group="Equipamento")
    # Rádio + antena (ombro esquerdo do peito) e granadas de atordoamento
    box("bolsa_radio", "pouch", (0.205, -0.145, 1.30), (0.075, 0.07, 0.15),
        rot_deg=(0, 0, -18), bevel=0.018, group="Equipamento")
    box("radio", "metalDark", (0.212, -0.152, 1.385), (0.055, 0.045, 0.07),
        rot_deg=(0, 0, -18), bevel=0.012, group="Equipamento")
    limb("radio_antena", "metalDark", (0.225, -0.16, 1.42), (0.255, -0.175, 1.66),
         0.005, 0.003, group="Equipamento")
    for i, z in enumerate((1.30, 1.185)):
        cylinder(f"granada_flash_{i + 1}", "metal", (-0.205, -0.15, z), 0.026, 0.095,
                 rot_deg=(0, 0, 14), group="Equipamento")
        cylinder(f"granada_flash_topo_{i + 1}", "accent", (-0.217, -0.15, z + 0.055),
                 0.020, 0.022, rot_deg=(0, 0, 14), group="Equipamento")
    # Bolsa utilitária no cinto (costas) + cantil
    box("bolsa_cinto_costas", "pouch", (-0.09, 0.165, 1.03), (0.16, 0.07, 0.13),
        bevel=0.025, group="Equipamento")
    cylinder("cantil", "pouch", (0.17, 0.15, 1.04), 0.042, 0.15, group="Equipamento")

    # ---- Mochila ----------------------------------------------------------
    box("mochila", "backpack", (0, 0.275, 1.235), (0.345, 0.185, 0.47), bevel=0.06, group="Equipamento")
    box("mochila_aba", "backpack", (0, 0.28, 1.475), (0.32, 0.20, 0.09), bevel=0.035, group="Equipamento")
    box("mochila_bolso", "pouch", (0, 0.385, 1.17), (0.24, 0.055, 0.28), bevel=0.03, group="Equipamento")
    box("mochila_patch", "accent", (0, 0.418, 1.30), (0.10, 0.012, 0.055), bevel=0.005, group="Equipamento")
    for s, lado in ((1, "esq"), (-1, "dir")):
        box(f"mochila_bolso_lateral_{lado}", "pouch", (s * 0.20, 0.27, 1.12),
            (0.07, 0.15, 0.24), bevel=0.028, group="Equipamento")
        box(f"mochila_correia_{lado}", "strap", (s * 0.155, 0.385, 1.24),
            (0.045, 0.02, 0.40), bevel=0.008, group="Equipamento")
    limb("mochila_rolo", "uniformDark", (-0.17, 0.28, 1.545), (0.17, 0.28, 1.545),
         0.062, 0.062, group="Equipamento")
    # Tubo de hidratação sobre o ombro direito até ao peito
    limb("tubo_hidratacao_1", "strap", (-0.14, 0.24, 1.46), (-0.17, 0.02, 1.50),
         0.011, 0.011, group="Equipamento")
    limb("tubo_hidratacao_2", "strap", (-0.17, 0.02, 1.50), (-0.155, -0.17, 1.38),
         0.011, 0.011, group="Equipamento")

    # ---- Braços (a segurar a arma) ---------------------------------------
    # ombro -> cotovelo -> pulso; mão direita no punho, esquerda no guarda-mão
    arms = {
        "esq": {"shoulder": (0.235, 0.0, 1.425), "elbow": (0.33, -0.16, 1.08),
                "wrist": (0.10, -0.40, 1.23), "hand": (0.13, -0.46, 1.22)},
        "dir": {"shoulder": (-0.235, 0.0, 1.425), "elbow": (-0.34, -0.03, 1.13),
                "wrist": (-0.09, -0.21, 1.22), "hand": (-0.06, -0.23, 1.225)},
    }
    for lado, j in arms.items():
        s = 1 if lado == "esq" else -1
        sphere(f"ombro_{lado}", "uniform", j["shoulder"], (0.092, 0.092, 0.088))
        box(f"ombreira_{lado}", "pad", (s * 0.245, 0, 1.475), (0.13, 0.15, 0.055),
            rot_deg=(0, s * 14, 0), bevel=0.022, group="Equipamento")
        limb(f"braco_{lado}", "uniform", j["shoulder"], j["elbow"], 0.076, 0.060)
        sphere(f"cotoveleira_{lado}", "pad",
               (j["elbow"][0] + s * 0.018, j["elbow"][1] + 0.028, j["elbow"][2] - 0.01),
               (0.058, 0.052, 0.066), group="Equipamento")
        limb(f"antebraco_{lado}", "uniform", j["elbow"], j["wrist"], 0.058, 0.044)
        # Protetor de antebraço (trecho intermédio, ligeiramente mais largo)
        mid_a = Vector(j["elbow"]).lerp(Vector(j["wrist"]), 0.30)
        mid_b = Vector(j["elbow"]).lerp(Vector(j["wrist"]), 0.72)
        limb(f"protetor_antebraco_{lado}", "pad", tuple(mid_a), tuple(mid_b), 0.064, 0.056,
             group="Equipamento")
        sphere(f"luva_{lado}", "glove", j["hand"], (0.048, 0.058, 0.050), group="Equipamento")
        box(f"luva_dedos_{lado}", "glove",
            (j["hand"][0], j["hand"][1] - 0.045, j["hand"][2] - 0.018),
            (0.075, 0.045, 0.055), rot_deg=(24, 0, s * 10), bevel=0.018, group="Equipamento")
    box("patch_braco_esq", "accent", (0.318, -0.085, 1.30), (0.016, 0.085, 0.06),
        rot_deg=(0, 0, -18), bevel=0.006, group="Equipamento")
    box("relogio_dir", "metalDark", (-0.185, -0.205, 1.225), (0.055, 0.055, 0.028),
        rot_deg=(30, 0, 35), bevel=0.01, group="Equipamento")

    # ---- Pernas ------------------------------------------------------------
    legs = {
        "esq": {"hip": (0.112, 0.0, 0.93), "knee": (0.132, -0.018, 0.525),
                "ankle": (0.142, 0.018, 0.155), "foot": (0.145, -0.052), "yaw": -7},
        "dir": {"hip": (-0.112, 0.0, 0.93), "knee": (-0.13, 0.012, 0.525),
                "ankle": (-0.15, 0.055, 0.155), "foot": (-0.152, -0.012), "yaw": 8},
    }
    for lado, j in legs.items():
        s = 1 if lado == "esq" else -1
        limb(f"coxa_{lado}", "uniform", j["hip"], j["knee"], 0.098, 0.072)
        box(f"bolso_cargo_{lado}", "uniformDark",
            (j["hip"][0] + s * 0.088, -0.01, 0.74), (0.045, 0.13, 0.17),
            bevel=0.018, group="Equipamento")
        # Joelheira frontal + correias
        box(f"joelheira_{lado}", "pad",
            (j["knee"][0], j["knee"][1] - 0.062, j["knee"][2]),
            (0.115, 0.05, 0.15), rot_deg=(6, 0, 0), bevel=0.022, group="Equipamento")
        box(f"joelheira_correia_{lado}", "strap",
            (j["knee"][0], j["knee"][1] + 0.01, j["knee"][2] - 0.095),
            (0.145, 0.145, 0.032), bevel=0.012, group="Equipamento")
        limb(f"canela_{lado}", "uniform", j["knee"], j["ankle"], 0.068, 0.050)
        cylinder(f"polaina_{lado}", "boot", (j["ankle"][0], j["ankle"][1], 0.165),
                 0.062, 0.13, group="Equipamento")
        # Bota: sola, cabedal, biqueira, calcanhar, atacadores
        fx, fy = j["foot"]
        yaw = (0, 0, j["yaw"])
        box(f"bota_sola_{lado}", "sole", (fx, fy, 0.026), (0.115, 0.305, 0.052),
            rot_deg=yaw, bevel=0.018, group="Equipamento")
        box(f"bota_cabedal_{lado}", "boot", (fx, fy + 0.018, 0.088), (0.105, 0.26, 0.085),
            rot_deg=yaw, bevel=0.032, group="Equipamento")
        sphere(f"bota_biqueira_{lado}", "boot", (fx, fy - 0.125, 0.062),
               (0.054, 0.062, 0.042), group="Equipamento")
        box(f"bota_calcanhar_{lado}", "sole", (fx, fy + 0.125, 0.045), (0.10, 0.06, 0.09),
            rot_deg=yaw, bevel=0.02, group="Equipamento")
        for i in range(2):
            box(f"bota_atacador_{lado}_{i + 1}", "strap",
                (fx, fy - 0.055 + i * 0.055, 0.132), (0.085, 0.028, 0.014),
                rot_deg=yaw, bevel=0.006, group="Equipamento")
    # Coldre na coxa direita + pistola
    box("coldre", "pouch", (-0.225, -0.01, 0.76), (0.055, 0.11, 0.20),
        bevel=0.018, group="Equipamento")
    box("pistola_cabo", "polymer", (-0.228, 0.005, 0.885), (0.04, 0.055, 0.085),
        rot_deg=(14, 0, 0), bevel=0.012, group="Arma")

    build_rifle()


def build_rifle():
    """Espingarda de assalto em low-ready: coronha junto ao ombro direito,
    cano para a frente (-Y), ligeiramente para a esquerda e para baixo."""
    origin = Vector((-0.175, -0.10, 1.345))          # fim da coronha
    axis = Vector((0.62, -0.72, -0.10)).normalized()  # direção do cano
    up = (Vector((0, 0, 1)) - axis * axis.z).normalized()
    side = axis.cross(up).normalized() * -1            # x local da arma
    # Matriz local da arma: x=lado, y=para trás (-axis), z=cima
    rot = Matrix((side, -axis, up)).transposed().to_3x3()

    def at(t, side_off=0.0, up_off=0.0):
        return tuple(origin + axis * t + side * side_off + up * up_off)

    def wbox(name, role, t, size, side_off=0.0, up_off=0.0, bevel=0.01, extra_rot=None):
        m = rot
        if extra_rot is not None:
            m = rot @ Euler([math.radians(a) for a in extra_rot], "XYZ").to_matrix()
        return box(name, role, at(t, side_off, up_off), size, rot_mat=m,
                   bevel=bevel, group="Arma")

    wbox("arma_coronha", "polymer", 0.075, (0.045, 0.17, 0.105), up_off=-0.012, bevel=0.016)
    wbox("arma_coronha_almofada", "strap", 0.008, (0.05, 0.03, 0.12), up_off=-0.012, bevel=0.01)
    wbox("arma_recetor", "metalDark", 0.27, (0.052, 0.24, 0.085), bevel=0.014)
    wbox("arma_carril_superior", "metal", 0.33, (0.034, 0.34, 0.022), up_off=0.052, bevel=0.006)
    wbox("arma_guarda_mao", "polymer", 0.475, (0.058, 0.20, 0.068), bevel=0.018)
    for i in range(3):  # ranhuras do guarda-mão
        wbox(f"arma_guarda_mao_ranhura_{i + 1}", "strap", 0.425 + i * 0.055,
             (0.064, 0.018, 0.05), bevel=0.005)
    limb("arma_cano", "metalDark", at(0.56), at(0.74), 0.0135, 0.0135, group="Arma")
    limb("arma_tapa_chamas", "metal", at(0.74), at(0.795), 0.021, 0.019, group="Arma")
    wbox("arma_mira_frontal", "metalDark", 0.70, (0.016, 0.03, 0.055), up_off=0.045, bevel=0.005)
    # Mira ótica (red-dot) + lente
    limb("arma_mira_otica", "metalDark", at(0.30, 0, 0.095), at(0.375, 0, 0.095),
         0.027, 0.027, group="Arma")
    sphere("arma_mira_lente", "lens", at(0.378, 0, 0.095), (0.021, 0.010, 0.021), group="Arma")
    wbox("arma_mira_suporte", "metalDark", 0.335, (0.03, 0.05, 0.035), up_off=0.062, bevel=0.006)
    # Punho, gatilho, carregador curvo (2 segmentos), punho frontal
    wbox("arma_punho", "polymer", 0.185, (0.042, 0.055, 0.125), up_off=-0.095,
         bevel=0.016, extra_rot=(22, 0, 0))
    wbox("arma_guarda_gatilho", "metalDark", 0.245, (0.02, 0.09, 0.045), up_off=-0.062, bevel=0.008)
    wbox("arma_carregador_1", "metalDark", 0.325, (0.04, 0.07, 0.14), up_off=-0.105,
         bevel=0.012, extra_rot=(-10, 0, 0))
    wbox("arma_carregador_2", "metalDark", 0.345, (0.038, 0.065, 0.11), up_off=-0.205,
         bevel=0.012, extra_rot=(-26, 0, 0))
    wbox("arma_punho_frontal", "polymer", 0.50, (0.04, 0.05, 0.105), up_off=-0.085,
         bevel=0.014, extra_rot=(14, 0, 0))
    wbox("arma_lanterna", "metalDark", 0.545, (0.035, 0.09, 0.04), side_off=-0.045,
         up_off=-0.01, bevel=0.01)
    sphere("arma_lanterna_lente", "lens", at(0.592, -0.045, -0.01),
           (0.014, 0.008, 0.014), group="Arma")
    wbox("arma_detalhe_accent", "accent", 0.27, (0.056, 0.09, 0.03), up_off=0.01, bevel=0.006)


def build_preview_scene():
    """Câmara/luz/chão só para inspeção no .blend (não são exportados)."""
    col = collection("CenaPreview")
    world = bpy.data.worlds.new("MundoPreview")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.60, 0.68, 1.0)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.55
    bpy.context.scene.world = world
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0))
    ground = bpy.context.active_object
    ground.name = "chao_preview"
    for c in list(ground.users_collection):
        c.objects.unlink(ground)
    col.objects.link(ground)
    mat = bpy.data.materials.new("MAT_chao")
    mat.diffuse_color = (0.16, 0.17, 0.19, 1.0)
    ground.data.materials.append(mat)

    bpy.ops.object.light_add(type="SUN", location=(2.5, -3, 4))
    sun = bpy.context.active_object
    sun.name = "sol_preview"
    sun.data.energy = 3.5
    sun.rotation_euler = Euler((math.radians(52), 0, math.radians(35)), "XYZ")
    for c in list(sun.users_collection):
        c.objects.unlink(sun)
    col.objects.link(sun)

    bpy.ops.object.camera_add(location=(1.15, -3.1, 1.35))
    cam = bpy.context.active_object
    cam.name = "camara_preview"
    direction = Vector((0, 0, 0.95)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    for c in list(cam.users_collection):
        c.objects.unlink(cam)
    col.objects.link(cam)
    bpy.context.scene.camera = cam


# --------------------------------------------------------------------------
# Exportação Blender -> Three.js
# --------------------------------------------------------------------------
# M: three = (x, z, -y)
M = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))


def export_parts():
    out = []
    for part in PARTS:
        obj = part["obj"]
        loc = obj.location
        position = [round(loc.x, 4), round(loc.z, 4), round(-loc.y, 4)]
        rot_blender = obj.rotation_quaternion.to_matrix() \
            if obj.rotation_mode == "QUATERNION" else obj.rotation_euler.to_matrix()
        rot_three = M @ rot_blender @ M.transposed()
        euler = rot_three.to_euler("XYZ")
        rotation = [round(a, 4) for a in euler]
        dims = part["dims"]
        if part["kind"] == "box":
            size = [round(dims[0], 4), round(dims[2], 4), round(dims[1], 4)]
        elif part["kind"] == "sphere":
            size = [round(dims[0], 4), round(dims[2], 4), round(dims[1], 4)]
        else:  # cylinder/cone: [raioTopo, raioBase, altura] (eixo Y no Three.js)
            size = [round(dims[1], 4), round(dims[0], 4), round(dims[2], 4)]
        entry = {
            "name": part["name"], "kind": part["kind"], "role": part["role"],
            "color": ROLES[part["role"]][0],
            "position": position, "rotation": rotation, "size": size,
        }
        if part["kind"] == "box" and part["bevel"] > 0:
            entry["bevel"] = part["bevel"]
        if part["ellipse"] != (1.0, 1.0):
            entry["ellipse"] = [part["ellipse"][0], part["ellipse"][1]]
        out.append(entry)
    return out


def estimate_triangles(parts):
    """Estimativa web: RoundedBox seg.1=108, esfera 12×8=168, cilindro 12 lados=48."""
    per_kind = {"box": 108, "sphere": 168, "cylinder": 48, "cone": 48}
    return sum(per_kind[p["kind"]] for p in parts)


def write_typescript(parts, path):
    lines = [
        "/**",
        " * GERADO AUTOMATICAMENTE por docs/blender/criar_soldado.py (Blender 4.2).",
        " * Não editar à mão — alterar o script e voltar a correr:",
        " *   blender -b --python docs/blender/criar_soldado.py",
        " *",
        " * Soldado tático próprio do projeto (sem assets externos), decomposto em",
        " * primitivas parametrizadas leves para preview/menu na web.",
        " * Espaço Three.js: Y para cima, soldado virado para +Z, pés em y=0,",
        " * altura total ≈ 1.85 m (com NVG levantado).",
        " * size: box=[largura,altura,profundidade] · sphere=[rx,ry,rz] ·",
        " *       cylinder/cone=[raioTopo,raioBase,altura] (eixo Y).",
        " */",
        "",
        "export type BlenderPartKind = 'box' | 'cylinder' | 'cone' | 'sphere';",
        "",
        "export type BlenderPartRole =",
        "  | 'uniform' | 'uniformDark' | 'vest' | 'helmet' | 'pouch' | 'backpack'",
        "  | 'pad' | 'strap' | 'skin' | 'glove' | 'boot' | 'sole' | 'polymer'",
        "  | 'metal' | 'metalDark' | 'visor' | 'lens' | 'accent';",
        "",
        "export interface BlenderSoldierPart {",
        "  name: string;",
        "  kind: BlenderPartKind;",
        "  role: BlenderPartRole;",
        "  /** Cor base (equipa azul); o builder recolore por equipa/accent. */",
        "  color: number;",
        "  position: readonly [number, number, number];",
        "  /** Euler XYZ em radianos. */",
        "  rotation: readonly [number, number, number];",
        "  size: readonly [number, number, number];",
        "  /** Raio de arredondamento (só box). */",
        "  bevel?: number;",
        "  /** Escala elíptica XZ (só cylinder/cone). */",
        "  ellipse?: readonly [number, number];",
        "}",
        "",
        f"export const BLENDER_SOLDIER_META = {{",
        f"  partCount: {len(parts)},",
        f"  estimatedTriangles: {estimate_triangles(parts)},",
        f"  heightMeters: 1.85,",
        f"  source: 'docs/blender/soldado-tatico.blend',",
        f"}} as const;",
        "",
        "export const BLENDER_SOLDIER_PARTS: readonly BlenderSoldierPart[] = [",
    ]
    for p in parts:
        fields = [
            f"name: '{p['name']}'", f"kind: '{p['kind']}'", f"role: '{p['role']}'",
            f"color: 0x{p['color']:06x}",
            "position: [%s]" % ", ".join(str(v) for v in p["position"]),
            "rotation: [%s]" % ", ".join(str(v) for v in p["rotation"]),
            "size: [%s]" % ", ".join(str(v) for v in p["size"]),
        ]
        if "bevel" in p:
            fields.append(f"bevel: {p['bevel']}")
        if "ellipse" in p:
            fields.append("ellipse: [%s]" % ", ".join(str(v) for v in p["ellipse"]))
        lines.append("  { " + ", ".join(fields) + " },")
    lines.append("];")
    lines.append("")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    script_dir = os.path.dirname(os.path.abspath(__file__))
    repo_root = os.path.abspath(os.path.join(script_dir, "..", ".."))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    build_soldier()
    build_preview_scene()

    parts = export_parts()
    blend_path = os.path.join(script_dir, "soldado-tatico.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path, compress=True)

    json_path = os.path.join(script_dir, "soldado-tatico.json")
    with open(json_path, "w", encoding="utf-8") as fh:
        json.dump({"meta": {"partCount": len(parts),
                            "estimatedTriangles": estimate_triangles(parts),
                            "heightMeters": 1.85},
                   "parts": parts}, fh, ensure_ascii=False, indent=1)

    if "--sem-ts" not in argv:
        ts_path = os.path.join(repo_root, "src", "game", "blenderSoldierData.ts")
        os.makedirs(os.path.dirname(ts_path), exist_ok=True)
        write_typescript(parts, ts_path)
        print(f"[soldado] TS: {ts_path} ({os.path.getsize(ts_path)} bytes)")

    print(f"[soldado] partes={len(parts)} triangulos_web~{estimate_triangles(parts)}")
    print(f"[soldado] blend: {blend_path} ({os.path.getsize(blend_path)} bytes)")
    print(f"[soldado] json: {json_path} ({os.path.getsize(json_path)} bytes)")


if __name__ == "__main__":
    main()
