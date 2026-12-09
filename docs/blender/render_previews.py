#!/usr/bin/env python3
"""
Strike War Team 2 Beta — previews PNG (renders Blender, NÃO screenshots do jogo).

Reconstrói soldado/variantes/props a partir dos JSON gerados por
criar_soldado.py / criar_variantes.py / criar_props.py e renderiza com luz
de estúdio e fundo limpo para docs/previews/:

  render-soldado-frente.png / render-soldado-costas.png
  render-personagem-<id>.png   (11 operadores)
  render-personagens-folha.png (11 + base, com etiquetas)
  render-faccoes-folha.png     (3 facções sobre o Alpha)
  render-prop-<id>.png         (8 props de mapa)
  render-props-folha.png
  render-mapa-composicao.png   (diorama simples de mapa com props+soldados)

Menu/loja/HUD reais são screenshots do jogo (outra frente) — não são
inventados aqui. Obra própria, sem assets externos.

Uso (a partir da raiz do repositório):
  blender -b --python docs/blender/render_previews.py
  blender -b --python docs/blender/render_previews.py -- --so folha
"""

import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
import _comum  # noqa: E402
from _comum import add_part, collection, material, part  # noqa: E402
import criar_soldado  # noqa: E402

D = math.radians
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "..", "previews"))

with open(os.path.join(SCRIPT_DIR, "soldado-tatico.json"), encoding="utf-8") as fh:
    SOLDADO = json.load(fh)["parts"]
with open(os.path.join(SCRIPT_DIR, "variantes.json"), encoding="utf-8") as fh:
    VARIANTES = json.load(fh)
with open(os.path.join(SCRIPT_DIR, "props.json"), encoding="utf-8") as fh:
    PROPS = json.load(fh)

TEAM_PALETTES = {
    "blue": {"uniform": 0x33557F, "uniformDark": 0x274263, "vest": 0x2A4A73, "helmet": 0x38699E},
    "red": {"uniform": 0x7A3535, "uniformDark": 0x5C2828, "vest": 0x6E2F2F, "helmet": 0x8F3D3D},
}


def soldier_material(role, hex_color):
    _hex, rough, metal = criar_soldado.ROLES[role]
    return material(role, hex_color, rough, metal,
                    emission=0.7 if role == "lens" else 0.0)


def build_soldier(col, offset=(0, 0, 0), yaw=0.0, team="blue", accent=0x3B82F6,
                  character=None, faction=None):
    specs = []
    if character:
        specs.append(VARIANTES["characters"][character])
    if faction:
        specs.append(VARIANTES["factions"][faction])
    palette = dict(TEAM_PALETTES[team])
    hide = []
    scale = [1.0, 1.0, 1.0]
    skin = None
    for spec in specs:
        palette.update({k: v for k, v in spec["palette"].items()})
        hide += spec["hidePrefixes"]
        scale = [scale[i] * spec["scale"][i] for i in range(3)]
        if spec.get("skinHex"):
            skin = spec["skinHex"]

    def color_of(p):
        if "colorHex" in p:
            return p["colorHex"]
        if p["role"] == "accent":
            return accent
        if p["role"] == "skin" and skin:
            return skin
        return palette.get(p["role"], p.get("color", 0x888888))

    parts = [p for p in SOLDADO
             if not any(p["name"].startswith(h) for h in hide)]
    for spec in specs:
        parts += spec["extraParts"]
    for p in parts:
        add_part(p, col, soldier_material(p["role"], color_of(p)),
                 offset=offset, yaw_deg=yaw, scale=tuple(scale))


def build_prop(col, prop_id, offset=(0, 0, 0), yaw=0.0, accent=0x2563EB):
    for p in PROPS["props"][prop_id]["parts"]:
        role = PROPS["meta"]["roles"][p["role"]]
        hex_color = accent if p["role"] == "accent" else p["color"]
        mat = material(p["role"], hex_color, role["roughness"], role["metalness"],
                       emission=0.5 if p["role"] == "lens" else 0.0)
        add_part(p, col, mat, offset=offset, yaw_deg=yaw)


def add_label(col, text, pos_three, size=0.1):
    """Etiqueta de texto a flutuar, virada para a câmara frontal (+Z)."""
    curve = bpy.data.curves.new(text, "FONT")
    curve.body = text
    curve.size = size
    curve.align_x = "CENTER"
    curve.extrude = 0.004
    obj = bpy.data.objects.new(f"etiqueta_{text}", curve)
    obj.location = (pos_three[0], -pos_three[2], pos_three[1])
    obj.rotation_euler = (D(90), 0, 0)
    obj.data.materials.append(material("etiqueta", 0x1F2937, 0.8, 0.0))
    col.objects.link(obj)
    return obj


def setup_scene(ground_hex=0xD6DAE0, bg_hex=0xE4E7EC):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _comum._MATERIALS.clear()
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    # Cycles CPU: Eevee exige EGL/GPU, indisponível neste ambiente headless.
    # Poucos samples + denoiser chegam para luz de estúdio direta.
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transparent_max_bounces = 2
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0

    world = bpy.data.worlds.new("estudio")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    r, g, b = ((bg_hex >> 16) & 255) / 255, ((bg_hex >> 8) & 255) / 255, (bg_hex & 255) / 255
    bg.inputs[0].default_value = (r, g, b, 1.0)
    bg.inputs[1].default_value = 0.55
    scene.world = world

    col = collection("Estudio")
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0))
    ground = bpy.context.active_object
    ground.name = "chao_estudio"
    for c in list(ground.users_collection):
        c.objects.unlink(ground)
    col.objects.link(ground)
    ground.data.materials.append(material("chao", ground_hex, 0.96, 0.0))

    sun_data = bpy.data.lights.new("sol", "SUN")
    sun_data.energy = 3.2
    sun_data.angle = D(4)
    sun = bpy.data.objects.new("sol_estudio", sun_data)
    sun.rotation_euler = (D(52), 0, D(35))
    col.objects.link(sun)

    fill_data = bpy.data.lights.new("preenchimento", "AREA")
    fill_data.energy = 450
    fill_data.shape = "RECTANGLE"
    fill_data.size = 6
    fill_data.size_y = 4
    fill = bpy.data.objects.new("luz_preenchimento", fill_data)
    fill.location = (-4, -5, 4.5)
    fill.rotation_euler = (Vector((0, 0, 1)) - fill.location).to_track_quat("-Z", "Y").to_euler()
    col.objects.link(fill)
    return scene


def render(scene, filename, cam_three, target_three, width, height, lens=42):
    cam_data = bpy.data.cameras.new("camara")
    cam_data.lens = lens
    cam = bpy.data.objects.new("camara_preview", cam_data)
    cam.location = (cam_three[0], -cam_three[2], cam_three[1])
    target = Vector((target_three[0], -target_three[2], target_three[1]))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.join(OUT_DIR, filename)
    bpy.ops.render.render(write_still=True)
    print(f"[previews] {filename} ({os.path.getsize(scene.render.filepath)} bytes)")


def render_soldier_base():
    scene = setup_scene()
    col = collection("Soldado")
    build_soldier(col)
    render(scene, "render-soldado-frente.png", (0.85, 1.35, 3.1), (0, 0.92, 0), 800, 1000)

    scene = setup_scene()
    col = collection("Soldado")
    build_soldier(col)
    render(scene, "render-soldado-costas.png", (-0.85, 1.4, -3.1), (0, 0.92, 0), 800, 1000)


def render_characters():
    for cid, spec in VARIANTES["characters"].items():
        scene = setup_scene()
        col = collection(cid)
        build_soldier(col, accent=spec["accentHex"], character=cid)
        render(scene, f"render-personagem-{cid}.png",
               (0.85, 1.35, 3.1), (0, 0.92, 0), 720, 960)


def render_character_sheet():
    scene = setup_scene()
    col = collection("Personagens")
    ids = list(VARIANTES["characters"].items())
    slots = [(x, z) for z in (0.0, -1.7, -3.4) for x in (-2.1, -0.7, 0.7, 2.1)]
    for (cid, spec), (x, z) in zip(ids, slots):
        build_soldier(col, offset=(x, 0, z), accent=spec["accentHex"], character=cid)
        add_label(col, spec["label"].split(" — ")[0], (x, 2.12, z), size=0.085)
    x, z = slots[11]
    build_soldier(col, offset=(x, 0, z))
    add_label(col, "Base Blender", (x, 2.12, z), size=0.085)
    render(scene, "render-personagens-folha.png",
           (0, 3.4, 6.8), (0, 0.85, -1.7), 1600, 1100, lens=38)


def render_faction_sheet():
    scene = setup_scene()
    col = collection("Faccoes")
    for i, (fid, spec) in enumerate(VARIANTES["factions"].items()):
        x = -1.5 + i * 1.5
        build_soldier(col, offset=(x, 0, 0), accent=spec["accentHex"],
                      character="operador_alpha", faction=fid)
        add_label(col, spec["label"].split(" — ")[0], (x, 2.25, 0), size=0.11)
    render(scene, "render-faccoes-folha.png",
           (0.6, 1.7, 5.2), (0, 1.0, 0), 1500, 950)


def render_props(only=None):
    for pid, spec in PROPS["props"].items():
        if only and pid != only:
            continue
        w, h, _d = spec["sizeMeters"]
        dist = max(w, h) * 1.9 + 1.4
        scene = setup_scene()
        col = collection(pid)
        build_prop(col, pid)
        render(scene, f"render-prop-{pid}.png",
               (dist * 0.52, h * 0.55 + dist * 0.34, dist),
               (0, h * 0.42, 0), 900, 680)


def render_prop_sheet():
    scene = setup_scene()
    col = collection("Props")
    layout = [
        ("caixa_militar", -4.6, 0.6, 18), ("barreira", -2.2, 0.6, 12),
        ("barril", -0.5, 0.6, 0), ("cone", 0.5, 0.6, 0),
        ("placa_sinalizacao", 1.7, 0.6, -10), ("sacos_areia", 3.6, 0.6, -14),
        ("modulo_ponte", -2.5, -2.6, 8), ("portal_tunel", 2.6, -2.8, -6),
    ]
    for pid, x, z, yaw in layout:
        build_prop(col, pid, offset=(x, 0, z), yaw=yaw)
        add_label(col, PROPS["props"][pid]["label"], (x, PROPS["props"][pid]["sizeMeters"][1] + 0.32, z),
                  size=0.13)
    render(scene, "render-props-folha.png",
           (0, 5.8, 13.0), (0, 0.75, -1.2), 1600, 1050, lens=36)


def render_map_composition():
    """Diorama simples: avenida, portal, ponte, props e 2 soldados."""
    scene = setup_scene(ground_hex=0x3A3F47, bg_hex=0xB8C7D9)
    col = collection("Mapa")

    def box(name, hex_color, pos, size, yaw=0.0, rough=0.95):
        p = part(name, "box", "mapa", pos, size, bevel=0.01)
        add_part(p, col, material("mapa", hex_color, rough, 0.0), yaw_deg=yaw)

    # Avenida + passeios + passadeira
    box("avenida", 0x2E3238, (0, 0.01, 0), (7, 0.02, 17))
    box("passeio_esq", 0x8B9096, (-4.6, 0.04, 0), (2.2, 0.08, 17))
    box("passeio_dir", 0x8B9096, (4.6, 0.04, 0), (2.2, 0.08, 17))
    for i in range(6):
        box(f"risco_avenida_{i}", 0xE8EAED, (0, 0.03, -6.5 + i * 2.6), (0.22, 0.012, 1.4))
    for i in range(5):
        box(f"passadeira_{i}", 0xE8EAED, (-2.6 + i * 1.3, 0.03, 3.4), (0.8, 0.012, 0.45))
    # Paredes de fundo simples (bairro) para dar escala
    box("parede_esq", 0x7A5A48, (-6.8, 2.2, -3), (2.4, 4.4, 7))
    box("parede_dir", 0x5F6B78, (6.8, 2.6, -2), (2.4, 5.2, 6))
    box("parede_fundo", 0x6B5A4A, (0, 2.4, -8.6), (13, 4.8, 1.2))

    build_prop(col, "portal_tunel", offset=(0, 0, -7.6))
    build_prop(col, "modulo_ponte", offset=(4.9, 0, 2.6), yaw=90)
    build_prop(col, "barreira", offset=(-2.4, 0, 1.2), yaw=14)
    build_prop(col, "barreira", offset=(2.5, 0, -3.4), yaw=-10, accent=0xDC2626)
    build_prop(col, "caixa_militar", offset=(-4.4, 0.08, 3.2), yaw=24)
    build_prop(col, "caixa_militar", offset=(-4.35, 0.7, 3.15), yaw=-8)
    build_prop(col, "barril", offset=(-3.4, 0, 3.6))
    build_prop(col, "barril", offset=(4.3, 0.08, -4.6), accent=0xDC2626)
    build_prop(col, "sacos_areia", offset=(3.9, 0.08, 0.4), yaw=-90)
    build_prop(col, "placa_sinalizacao", offset=(-4.5, 0.08, -1.6), yaw=18)
    for i, (x, z) in enumerate(((-3.2, 4.6), (-1.6, 4.9), (0.0, 5.1), (1.6, 4.9))):
        build_prop(col, "cone", offset=(x, 0, z))

    build_soldier(col, offset=(-1.5, 0, 2.2), yaw=24, team="blue",
                  accent=0x3B82F6, character="operador_alpha", faction="humanos")
    build_soldier(col, offset=(1.7, 0, -1.4), yaw=-150, team="red",
                  accent=0xDC2626, character="sargento_lima", faction="mercenarios")
    build_soldier(col, offset=(-4.4, 0.08, -4.2), yaw=40, team="blue",
                  accent=0x10B981, character="medica_costa")

    render(scene, "render-mapa-composicao.png",
           (7.5, 5.8, 11.5), (0, 0.9, -1.2), 1600, 1000, lens=36)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    os.makedirs(OUT_DIR, exist_ok=True)
    jobs = {
        "soldado": render_soldier_base,
        "personagens": render_characters,
        "folha": render_character_sheet,
        "faccoes": render_faction_sheet,
        "props": render_props,
        "props-folha": render_prop_sheet,
        "mapa": render_map_composition,
    }
    selected = jobs.values()
    if "--so" in argv:
        name = argv[argv.index("--so") + 1]
        if name.startswith("prop:"):
            selected = [lambda: render_props(only=name.split(":", 1)[1])]
        else:
            selected = [jobs[name]]
    for job in selected:
        job()
    print(f"[previews] concluído -> {OUT_DIR}")


if __name__ == "__main__":
    main()
