#!/usr/bin/env python3
"""
Utilidades partilhadas dos scripts Blender do Strike War Team 2 Beta.

Obra própria do projeto (sem assets externos). Convenção de dados em todo o
pipeline (variantes, props, previews):

  - Dados/exportação em espaço Three.js: Y para cima, frente = +Z, pés/base
    em y=0, metros. size: box=[largura,altura,profundidade] ·
    sphere=[rx,ry,rz] · cylinder/cone=[raioTopo,raioBase,altura] (eixo Y).
  - Blender: Z para cima, frente = -Y. Conversão three=(x, z, -y), ou seja
    blender=(x, -z, y); rotações via M^T·R·M com a mesma troca.
"""

import math

import bpy
from mathutils import Euler, Matrix, Vector

# M: three = M @ blender
M = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))

_MATERIALS = {}


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name, hex_color, roughness=0.85, metalness=0.0, emission=0.0):
    """Material Principled partilhado por (nome, cor, roughness, metalness)."""
    key = (name, hex_color, roughness, metalness, emission)
    if key in _MATERIALS:
        return _MATERIALS[key]
    mat = bpy.data.materials.new(f"MAT_{name}_{hex_color:06x}")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    r, g, b = ((hex_color >> 16) & 255) / 255, ((hex_color >> 8) & 255) / 255, (hex_color & 255) / 255
    linear = (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), 1.0)
    bsdf.inputs["Base Color"].default_value = linear
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metalness
    if emission > 0:
        bsdf.inputs["Emission Color"].default_value = linear
        bsdf.inputs["Emission Strength"].default_value = emission
    mat.diffuse_color = (r, g, b, 1.0)
    _MATERIALS[key] = mat
    return mat


def collection(name, parent=None):
    col = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(col)
    return col


def _smooth(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = True


def add_part(part, col, mat, offset=(0.0, 0.0, 0.0), yaw_deg=0.0, scale=(1.0, 1.0, 1.0)):
    """
    Cria no Blender um objeto a partir de uma parte parametrizada (espaço
    Three.js). offset/yaw/scale colocam a peça num conjunto (grelha,
    composição) sem alterar os dados exportados.
    """
    kind = part["kind"]
    pos = Vector(part["position"])
    size = part["size"]
    rot = Euler(part.get("rotation", (0.0, 0.0, 0.0)), "XYZ").to_matrix().to_4x4()

    yaw = Matrix.Rotation(math.radians(yaw_deg), 4, "Y")
    pos = Vector((pos.x * scale[0], pos.y * scale[1], pos.z * scale[2]))
    pos = yaw @ pos + Vector(offset)
    rot_three = yaw @ rot
    rot_blender = M.transposed().to_4x4() @ rot_three @ M.to_4x4()

    loc_blender = (pos.x, -pos.z, pos.y)
    if kind == "box":
        bpy.ops.mesh.primitive_cube_add(location=loc_blender)
        obj = bpy.context.active_object
        obj.dimensions = (size[0] * scale[0], size[2] * scale[2], size[1] * scale[1])
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        width = min(part.get("bevel", 0.01), min(obj.dimensions) * 0.42)
        if width > 0.001:
            mod = obj.modifiers.new("Arredondar", "BEVEL")
            mod.width = width
            mod.segments = 2
            mod.limit_method = "ANGLE"
    elif kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=14, location=loc_blender)
        obj = bpy.context.active_object
        obj.scale = (size[0] * scale[0], size[2] * scale[2], size[1] * scale[1])
        _smooth(obj)
    elif kind in ("cylinder", "cone"):
        bpy.ops.mesh.primitive_cone_add(
            vertices=20, radius1=size[1], radius2=size[0],
            depth=size[2] * scale[1], location=loc_blender)
        obj = bpy.context.active_object
        ellipse = part.get("ellipse", (1.0, 1.0))
        obj.scale = (ellipse[0] * scale[0], ellipse[1] * scale[2], 1.0)
        _smooth(obj)
    else:
        raise ValueError(f"kind desconhecido: {kind}")

    obj.name = part["name"]
    obj.rotation_euler = rot_blender.to_euler("XYZ")
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    return obj


def part(name, kind, role, position, size, rotation=(0.0, 0.0, 0.0),
         color=None, bevel=None):
    """Atalho para definir uma parte (espaço Three.js, rotações em radianos)."""
    p = {
        "name": name, "kind": kind, "role": role,
        "position": [round(float(v), 4) for v in position],
        "rotation": [round(float(v), 4) for v in rotation],
        "size": [round(float(v), 4) for v in size],
    }
    if color is not None:
        p["colorHex"] = color
    if bevel is not None:
        p["bevel"] = bevel
    return p


def estimate_triangles(parts):
    """Estimativa web: RoundedBox seg.1=108, esfera 12×8=168, cilindro 12 lados=48."""
    per_kind = {"box": 108, "sphere": 168, "cylinder": 48, "cone": 48}
    return sum(per_kind[p["kind"]] for p in parts)


def ts_part(p, indent="      "):
    fields = [
        f"name: '{p['name']}'", f"kind: '{p['kind']}'", f"role: '{p['role']}'",
        "position: [%s]" % ", ".join(str(v) for v in p["position"]),
        "rotation: [%s]" % ", ".join(str(v) for v in p["rotation"]),
        "size: [%s]" % ", ".join(str(v) for v in p["size"]),
    ]
    if "color" in p:
        fields.append(f"color: 0x{p['color']:06x}")
    if "colorHex" in p:
        fields.append(f"colorHex: 0x{p['colorHex']:06x}")
    if "bevel" in p:
        fields.append(f"bevel: {p['bevel']}")
    if "ellipse" in p:
        fields.append("ellipse: [%s]" % ", ".join(str(v) for v in p["ellipse"]))
    return indent + "{ " + ", ".join(fields) + " },"
