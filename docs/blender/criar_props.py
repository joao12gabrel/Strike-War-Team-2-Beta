#!/usr/bin/env python3
"""
Strike War Team 2 Beta — props de mapa modelados proceduralmente no Blender.

Obra própria do projeto (sem assets externos). Peças com detalhe para os
mapas (caixa militar, barreira, barril, cone, placa de sinalização, módulo
de ponte, portal de túnel, sacos de areia), decompostas em primitivas
parametrizadas leves — o jogo reconstrói-as sem GLTF/loaders e partilha
geometrias/materiais entre instâncias (src/game/blenderProps.ts).

Gera:
  - docs/blender/props.blend        (peças em grelha, editáveis)
  - docs/blender/props.json         (dados intermédios p/ previews)
  - src/game/blenderPropsData.ts    (dados leves para a web)

Uso (a partir da raiz do repositório):
  blender -b --python docs/blender/criar_props.py

Espaço Three.js (ver _comum.py): Y cima, frente +Z, base em y=0, metros.
Papel 'accent' é recoloreável na web (equipa/mapa); os restantes têm cor fixa.
"""

import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from _comum import add_part, collection, estimate_triangles, material, part, ts_part  # noqa: E402

D = math.radians

# role -> (hex sRGB, roughness, metalness)
ROLES = {
    "concrete":     (0x9AA0A6, 0.95, 0.0),
    "concreteDark": (0x6B7280, 0.95, 0.0),
    "metal":        (0x6B7684, 0.45, 0.75),
    "metalDark":    (0x2E343C, 0.55, 0.65),
    "olive":        (0x4B5A3E, 0.9, 0.0),
    "wood":         (0x8A6B48, 0.92, 0.0),
    "orange":       (0xE85D1F, 0.8, 0.0),
    "white":        (0xE8EAED, 0.7, 0.0),
    "hazard":       (0xE8B81C, 0.75, 0.0),
    "accent":       (0x2563EB, 0.65, 0.05),
    "lens":         (0xFDE68A, 0.2, 0.1),
    "rubber":       (0x1F2226, 0.98, 0.0),
    "sand":         (0xA68F66, 0.98, 0.0),
}


def caixa_militar():
    p = [
        part("corpo", "box", "olive", (0, 0.29, 0), (0.95, 0.5, 0.62), bevel=0.03),
        part("tampa", "box", "olive", (0, 0.565, 0), (0.99, 0.09, 0.66), bevel=0.025),
        part("tampa_rebordo", "box", "metalDark", (0, 0.515, 0), (1.0, 0.035, 0.67)),
        part("placa_frente", "box", "white", (0, 0.34, 0.318), (0.42, 0.2, 0.014)),
        part("placa_risco", "box", "accent", (0, 0.34, 0.328), (0.34, 0.045, 0.01)),
        part("placa_risco2", "box", "metalDark", (0, 0.27, 0.328), (0.26, 0.03, 0.01)),
    ]
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.append(part(f"canto_{sx}_{sz}", "box", "metalDark",
                          (0.455 * sx, 0.29, 0.29 * sz), (0.07, 0.54, 0.07), bevel=0.015))
            p.append(part(f"pe_{sx}_{sz}", "box", "rubber",
                          (0.4 * sx, 0.025, 0.24 * sz), (0.12, 0.05, 0.12)))
        p += [
            part(f"pega_{sx}", "box", "metalDark", (0.53 * sx, 0.36, 0),
                 (0.035, 0.045, 0.3), bevel=0.012),
            part(f"pega_montante_a_{sx}", "box", "metalDark", (0.5 * sx, 0.36, 0.14),
                 (0.06, 0.04, 0.04)),
            part(f"pega_montante_b_{sx}", "box", "metalDark", (0.5 * sx, 0.36, -0.14),
                 (0.06, 0.04, 0.04)),
            part(f"fecho_{sx}", "box", "metal", (0.3 * sx, 0.5, 0.33),
                 (0.09, 0.13, 0.03), bevel=0.01),
        ]
    for i, x in enumerate((-0.3, 0.0, 0.3)):
        p.append(part(f"nervura_{i+1}", "box", "metalDark", (x, 0.29, 0.315),
                      (0.05, 0.46, 0.02)))
    return p


def barreira():
    p = [
        part("base", "box", "concreteDark", (0, 0.09, 0), (2.0, 0.18, 0.58), bevel=0.02),
        part("corpo_inferior", "box", "concrete", (0, 0.36, 0), (2.0, 0.38, 0.44), bevel=0.03),
        part("corpo_superior", "box", "concrete", (0, 0.68, 0), (2.0, 0.34, 0.26), bevel=0.03),
        part("topo", "box", "concreteDark", (0, 0.89, 0), (2.02, 0.09, 0.3), bevel=0.02),
        part("refletor_esq", "box", "lens", (-0.82, 0.72, 0.14), (0.12, 0.06, 0.02)),
        part("refletor_dir", "box", "lens", (0.82, 0.72, 0.14), (0.12, 0.06, 0.02)),
        part("olhal_esq", "box", "metal", (-0.6, 0.97, 0), (0.05, 0.09, 0.03)),
        part("olhal_dir", "box", "metal", (0.6, 0.97, 0), (0.05, 0.09, 0.03)),
    ]
    for i in range(5):
        x = -0.8 + i * 0.4
        p.append(part(f"risco_perigo_{i+1}", "box", "hazard", (x, 0.36, 0.232),
                      (0.16, 0.34, 0.018), rotation=(0, 0, D(32))))
        p.append(part(f"risco_perigo_tras_{i+1}", "box", "hazard", (x, 0.36, -0.232),
                      (0.16, 0.34, 0.018), rotation=(0, 0, D(-32))))
    return p


def barril():
    p = [
        part("corpo", "cylinder", "accent", (0, 0.475, 0), (0.32, 0.32, 0.95)),
        part("tampa", "cylinder", "metalDark", (0, 0.965, 0), (0.3, 0.32, 0.05)),
        part("fundo", "cylinder", "metalDark", (0, 0.025, 0), (0.325, 0.325, 0.05)),
        part("banda_perigo", "cylinder", "hazard", (0, 0.52, 0), (0.328, 0.328, 0.11)),
        part("placa", "box", "white", (0, 0.72, 0.318), (0.24, 0.16, 0.014)),
        part("placa_risco", "box", "metalDark", (0, 0.72, 0.328), (0.18, 0.04, 0.01)),
        part("bocal", "cylinder", "metal", (0.16, 1.0, 0.1), (0.045, 0.045, 0.045)),
    ]
    for i, y in enumerate((0.18, 0.36, 0.7, 0.86)):
        p.append(part(f"nervura_{i+1}", "cylinder", "metalDark", (0, y, 0),
                      (0.335, 0.335, 0.035)))
    return p


def cone():
    return [
        part("base", "box", "rubber", (0, 0.025, 0), (0.38, 0.05, 0.38), bevel=0.015),
        part("corpo", "cone", "orange", (0, 0.36, 0), (0.035, 0.175, 0.64)),
        part("banda_branca", "cone", "white", (0, 0.38, 0), (0.098, 0.128, 0.17)),
        part("banda_refletora", "cone", "lens", (0, 0.56, 0), (0.058, 0.075, 0.07)),
        part("topo", "sphere", "orange", (0, 0.685, 0), (0.037, 0.03, 0.037)),
    ]


def placa_sinalizacao():
    p = [
        part("base", "box", "concreteDark", (0, 0.09, 0), (0.55, 0.18, 0.55), bevel=0.02),
        part("poste", "cylinder", "metal", (0, 1.15, 0), (0.04, 0.045, 2.15)),
        part("poste_colar", "cylinder", "metalDark", (0, 0.32, 0), (0.065, 0.065, 0.09)),
        part("placa_moldura", "box", "metalDark", (0, 1.95, 0), (1.16, 0.7, 0.05), bevel=0.02),
        part("placa_face", "box", "white", (0, 1.95, 0.032), (1.06, 0.6, 0.02)),
        part("placa_face_tras", "box", "white", (0, 1.95, -0.032), (1.06, 0.6, 0.02)),
        part("placa_faixa", "box", "accent", (0, 2.16, 0.045), (1.06, 0.13, 0.012)),
        part("placa_faixa_tras", "box", "accent", (0, 2.16, -0.045), (1.06, 0.13, 0.012)),
    ]
    # Setas (chevrons) para a direita na frente, esquerda atrás
    for lado, z, sinal in (("frente", 0.048, 1), ("tras", -0.048, -1)):
        for i, x in enumerate((-0.28, 0.05)):
            for j, ry in enumerate((-38, 38)):
                p.append(part(f"seta_{lado}_{i+1}_{j+1}", "box", "metalDark",
                              (x * sinal, 1.86 + (0.09 if j == 0 else -0.09), z),
                              (0.3, 0.075, 0.012), rotation=(0, 0, D(ry * sinal))))
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.append(part(f"parafuso_{sx}_{sy}", "cylinder", "metal",
                          (0.5 * sx, 1.95 + 0.27 * sy, 0.045), (0.018, 0.018, 0.02),
                          rotation=(D(90), 0, 0)))
    return p


def modulo_ponte():
    p = [
        part("tabuleiro", "box", "concreteDark", (0, 0.55, 0), (4.2, 0.18, 2.2), bevel=0.02),
        part("piso_metal", "box", "metalDark", (0, 0.655, 0), (4.2, 0.03, 1.9)),
        part("viga_esq", "box", "metal", (-1.4, 0.36, 0), (0.22, 0.24, 2.0)),
        part("viga_dir", "box", "metal", (1.4, 0.36, 0), (0.22, 0.24, 2.0)),
        part("pilar_esq", "box", "concrete", (-1.4, 0.12, 0), (0.5, 0.24, 1.6), bevel=0.02),
        part("pilar_dir", "box", "concrete", (1.4, 0.12, 0), (0.5, 0.24, 1.6), bevel=0.02),
    ]
    for sz in (-1, 1):
        p += [
            part(f"borda_perigo_{sz}", "box", "hazard", (0, 0.665, 1.02 * sz),
                 (4.2, 0.035, 0.14)),
            part(f"corrimao_{sz}", "box", "metal", (0, 1.62, 1.04 * sz),
                 (4.2, 0.07, 0.07), bevel=0.02),
            part(f"corrimao_meio_{sz}", "box", "metal", (0, 1.18, 1.04 * sz),
                 (4.2, 0.045, 0.045)),
            part(f"faixa_accent_{sz}", "box", "accent", (0, 1.42, 1.045 * sz),
                 (4.2, 0.06, 0.02)),
        ]
        for i in range(5):
            x = -2.0 + i * 1.0
            p.append(part(f"poste_{sz}_{i+1}", "box", "metalDark", (x, 1.14, 1.04 * sz),
                          (0.07, 0.96, 0.07), bevel=0.012))
        for i in range(4):
            x = -1.5 + i * 1.0
            p.append(part(f"diagonal_{sz}_{i+1}", "box", "metal", (x, 1.38, 1.04 * sz),
                          (0.05, 0.62, 0.04), rotation=(0, 0, D(52 if i % 2 else -52))))
    for i in range(6):
        x = -1.75 + i * 0.7
        p.append(part(f"risco_piso_{i+1}", "box", "white", (x, 0.675, 0),
                      (0.34, 0.012, 0.1)))
    return p


def portal_tunel():
    p = [
        part("lintel", "box", "concrete", (0, 3.25, 0), (4.4, 0.72, 0.68), bevel=0.04),
        part("lintel_faixa", "box", "accent", (0, 3.02, 0.35), (4.4, 0.14, 0.02)),
        part("placa", "box", "white", (0, 3.32, 0.355), (1.5, 0.44, 0.025)),
        part("placa_risco", "box", "metalDark", (0, 3.32, 0.372), (1.1, 0.09, 0.012)),
        part("placa_risco2", "box", "accent", (0, 3.18, 0.372), (0.8, 0.05, 0.012)),
    ]
    for sx in (-1, 1):
        p += [
            part(f"pilar_{sx}", "box", "concrete", (1.95 * sx, 1.45, 0),
                 (0.55, 2.9, 0.65), bevel=0.04),
            part(f"plinto_{sx}", "box", "concreteDark", (1.95 * sx, 0.14, 0),
                 (0.78, 0.28, 0.85), bevel=0.02),
            part(f"moldura_interior_{sx}", "box", "hazard", (1.64 * sx, 1.45, 0.34),
                 (0.09, 2.9, 0.02)),
        ]
        for i in range(4):
            p.append(part(f"risco_pilar_{sx}_{i+1}", "box", "hazard",
                          (1.95 * sx, 0.55 + i * 0.62, 0.335), (0.34, 0.16, 0.018),
                          rotation=(0, 0, D(30 * sx))))
    for i, x in enumerate((-1.2, 0.0, 1.2)):
        p += [
            part(f"luz_suporte_{i+1}", "box", "metalDark", (x, 2.86, 0.18),
                 (0.16, 0.07, 0.3), bevel=0.015),
            part(f"luz_{i+1}", "box", "lens", (x, 2.82, 0.3),
                 (0.13, 0.035, 0.12)),
        ]
    return p


def sacos_areia():
    p = []
    rows = [(0.14, 5, 0.0), (0.38, 5, 0.18), (0.62, 4, 0.0)]
    n = 0
    for y, count, off in rows:
        for i in range(count):
            x = -0.72 + i * 0.36 + off
            for z in (-0.16, 0.16):
                n += 1
                p.append(part(f"saco_{n}", "box", "sand" if n % 3 else "olive",
                              (x, y, z), (0.4, 0.24, 0.34),
                              rotation=(0, D((n % 5 - 2) * 4), 0), bevel=0.09))
    p.append(part("saco_topo", "box", "olive", (0, 0.84, 0), (0.42, 0.22, 0.36),
                  rotation=(0, D(8), 0), bevel=0.09))
    return p


PROPS = {
    "caixa_militar": ("Caixa militar", (1.06, 0.62, 0.7), caixa_militar),
    "barreira": ("Barreira de betão", (2.02, 1.02, 0.6), barreira),
    "barril": ("Barril industrial", (0.67, 1.03, 0.67), barril),
    "cone": ("Cone de sinalização", (0.38, 0.72, 0.38), cone),
    "placa_sinalizacao": ("Placa de sinalização", (1.16, 2.3, 0.55), placa_sinalizacao),
    "modulo_ponte": ("Módulo de ponte", (4.2, 1.66, 2.2), modulo_ponte),
    "portal_tunel": ("Portal de túnel", (4.4, 3.62, 0.85), portal_tunel),
    "sacos_areia": ("Sacos de areia", (1.9, 0.96, 0.72), sacos_areia),
}


def write_typescript(path, built):
    lines = [
        "/**",
        " * GERADO AUTOMATICAMENTE por docs/blender/criar_props.py (Blender 4.2).",
        " * Não editar à mão — alterar o script e voltar a correr:",
        " *   blender -b --python docs/blender/criar_props.py",
        " *",
        " * Props de mapa próprios do projeto (sem assets externos), decompostos",
        " * em primitivas parametrizadas leves. Espaço Three.js: Y cima, frente",
        " * +Z, base em y=0, metros. Papel 'accent' é recoloreável na web.",
        " */",
        "",
        "export type BlenderPropId =",
        "  | " + " | ".join(f"'{pid}'" for pid in PROPS) + ";",
        "",
        "export type BlenderPropRole =",
        "  | " + " | ".join(f"'{r}'" for r in ROLES) + ";",
        "",
        "export interface BlenderPropPart {",
        "  name: string;",
        "  kind: 'box' | 'cylinder' | 'cone' | 'sphere';",
        "  role: BlenderPropRole;",
        "  /** Cor base; o builder recolore o papel 'accent'. */",
        "  color: number;",
        "  position: readonly [number, number, number];",
        "  rotation: readonly [number, number, number];",
        "  size: readonly [number, number, number];",
        "  bevel?: number;",
        "}",
        "",
        "export interface BlenderPropSpec {",
        "  id: BlenderPropId;",
        "  label: string;",
        "  /** Dimensões aproximadas [largura, altura, profundidade] em metros. */",
        "  sizeMeters: readonly [number, number, number];",
        "  parts: readonly BlenderPropPart[];",
        "}",
        "",
        "export const BLENDER_PROP_ROLE_MATERIAL: Record<",
        "  BlenderPropRole,",
        "  { roughness: number; metalness: number }",
        "> = {",
    ]
    for role, (_hex, rough, metal) in ROLES.items():
        lines.append(f"  {role}: {{ roughness: {rough}, metalness: {metal} }},")
    lines += ["};", "", "export const BLENDER_PROPS: Record<BlenderPropId, BlenderPropSpec> = {"]
    for pid, (label, size, _fn) in PROPS.items():
        lines.append(f"  {pid}: {{")
        lines.append(f"    id: '{pid}',")
        lines.append(f"    label: {json.dumps(label, ensure_ascii=False)},")
        lines.append("    sizeMeters: [%s]," % ", ".join(str(v) for v in size))
        lines.append("    parts: [")
        for p in built[pid]:
            q = dict(p, color=ROLES[p["role"]][0])
            lines.append(ts_part(q, indent="      "))
        lines.append("    ],")
        lines.append("  },")
    lines.append("};")
    lines.append("")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    repo_root = os.path.abspath(os.path.join(script_dir, "..", ".."))
    built = {pid: fn() for pid, (_l, _s, fn) in PROPS.items()}

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"

    # Grelha de apresentação no .blend (dados exportados são locais, base y=0)
    slots = {
        "caixa_militar": (-5.2, 3.4), "barreira": (-1.8, 3.4), "barril": (0.6, 3.4),
        "cone": (1.8, 3.4), "placa_sinalizacao": (3.4, 3.4), "sacos_areia": (5.6, 3.4),
        "modulo_ponte": (-2.6, -1.6), "portal_tunel": (2.8, -1.6),
    }
    for pid, parts in built.items():
        col = collection(pid)
        ox, oz = slots[pid]
        for p in parts:
            hex_color, rough, metal = ROLES[p["role"]]
            mat = material(p["role"], hex_color, rough, metal,
                           emission=0.5 if p["role"] == "lens" else 0.0)
            add_part(p, col, mat, offset=(ox, 0, oz))

    # Câmara/sol simples para abrir o .blend já enquadrado
    sun_data = bpy.data.lights.new("sol", "SUN")
    sun_data.energy = 3.5
    sun = bpy.data.objects.new("sol_preview", sun_data)
    sun.rotation_euler = (D(52), 0, D(35))
    scene.collection.objects.link(sun)
    cam_data = bpy.data.cameras.new("camara")
    cam = bpy.data.objects.new("camara_preview", cam_data)
    cam.location = (0, -13, 6.5)
    from mathutils import Vector
    cam.rotation_euler = (Vector((0, 0, 0.8)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam

    blend_path = os.path.join(script_dir, "props.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path, compress=True)

    data = {
        "meta": {"source": "docs/blender/props.blend",
                 "roles": {r: {"color": v[0], "roughness": v[1], "metalness": v[2]}
                           for r, v in ROLES.items()}},
        "props": {
            pid: {"label": label, "sizeMeters": list(size),
                  "partCount": len(built[pid]),
                  "estimatedTriangles": estimate_triangles(built[pid]),
                  "parts": [dict(p, color=ROLES[p["role"]][0]) for p in built[pid]]}
            for pid, (label, size, _fn) in PROPS.items()
        },
    }
    json_path = os.path.join(script_dir, "props.json")
    with open(json_path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)

    ts_path = os.path.join(repo_root, "src", "game", "blenderPropsData.ts")
    write_typescript(ts_path, built)

    for pid in PROPS:
        print(f"[props] {pid}: partes={len(built[pid])} "
              f"triangulos~{estimate_triangles(built[pid])}")
    print(f"[props] blend: {blend_path} ({os.path.getsize(blend_path)} bytes)")
    print(f"[props] json: {json_path} ({os.path.getsize(json_path)} bytes)")
    print(f"[props] ts: {ts_path} ({os.path.getsize(ts_path)} bytes)")


if __name__ == "__main__":
    main()
