#!/usr/bin/env python3
"""
Gera os assets de identidade visual do menu a partir das imagens próprias
geradas para o projeto (folha de mapas + hero do menu, em docs/previews/):

  src/assets/images/mapa-{bairro,industrial,labirinto,porto,vila}.webp
      painéis recortados da folha (sem o texto/moldura gerados; os nomes
      vêm da UI), 640x400, WebP leve para os cartões do seletor de mapas.
  src/assets/images/menu-hero-retrato.webp   (768x1365, fundo telemóvel)
  src/assets/images/menu-hero-paisagem.webp  (1280x720, fundo PC/horizontal;
      composição: cena à direita sobre fundo desfocado da mesma imagem)
  docs/previews/composicao-identidade-*.png  (painel + nome/tag/marco/clima)
  docs/previews/minimapa.png                 (réplica PIL do Minimap.tsx)
  docs/previews/menu-principal.png           (composição do menu, não screenshot)

Uso: python3 docs/previews/gerar_identidade_menu.py   (a partir da raiz)
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PREV = os.path.join(ROOT, "docs", "previews")
ASSETS = os.path.join(ROOT, "src", "assets", "images")
SHEET = os.path.join(
    PREV,
    "media-generation-strike-war-team-mapas-identida-0-648b8062-5359-4365-a1ce-563f763ff2c4.webp",
)
LOADING = os.path.join(
    PREV,
    "media-generation-strike-war-team-loading-mapa-0-1b801d33-d544-40c8-b75d-74b21bf111a3.webp",
)
HERO = os.path.join(
    PREV,
    "media-generation-strike-war-team-menu-profissio-0-89b730f2-a965-498f-a9c6-886bd225519c.webp",
)

FONT_DIR = "/usr/share/fonts/truetype/noto"
def font(name, size):
    return ImageFont.truetype(os.path.join(FONT_DIR, name), size)

F_BLACK = lambda s: font("NotoSansDisplay-Black.ttf", s)
F_XBOLD = lambda s: font("NotoSans-ExtraBold.ttf", s)
F_BOLD = lambda s: font("NotoSans-Bold.ttf", s)
F_REG = lambda s: font("NotoSans-Regular.ttf", s)

# Painéis na folha 1920x1280 (verificados visualmente; inset tira a moldura
# e os cantos táticos gerados — nenhum texto gerado entra nos recortes).
MAPS = [
    dict(key="bairro", box=(58, 286, 638, 682), focal=0.46,
         name="BAIRRO TÁTICO", tag="CS:GO STYLE · URBANO", accent=(245, 158, 11),
         landmark="Torre do Relógio a nordeste + bandeirinhas sobre a avenida",
         clima="Pólen/folhas quentes ao entardecer, poças no asfalto"),
    dict(key="industrial", box=(690, 286, 1270, 682), focal=0.52,
         name="COMPLEXO INDUSTRIAL", tag="HANGAR FECHADO · CQC", accent=(56, 189, 248),
         landmark="Pórtico-grua amarelo sobre a ponte, cones de luz do hangar",
         clima="Poeira fria em suspensão, manchas de óleo"),
    dict(key="labirinto", box=(1322, 286, 1866, 682), focal=0.58,
         name="LABIRINTO NOTURNO", tag="KILLHOUSE · NÉVOA DENSA", accent=(34, 211, 238),
         landmark="Torre de vigia com anel ciano + lua crescente",
         clima="Névoa baixa e motas ciano, setas-guia no chão"),
    dict(key="porto", box=(58, 818, 926, 1222), focal=0.52,
         name="PORTO DAS DOCAS", tag="DOCAS · AMANHECER", accent=(251, 146, 60),
         landmark="Farol às riscas no molhe este, feixe sobre as docas",
         clima="Salpicos do mar ao amanhecer, poças no cais"),
    dict(key="vila", box=(994, 818, 1866, 1222), focal=0.46,
         name="VILA ABANDONADA", tag="RUÍNAS · CREPÚSCULO", accent=(167, 139, 250),
         landmark="Capela em ruínas com sino a nordeste, árvores mortas",
         clima="Cinza em suspensão, névoa fria nas ruínas"),
]


def cover(im, w, h, focal_x=0.5, focal_y=0.5):
    """Redimensiona para cobrir w x h e recorta à volta do ponto focal."""
    scale = max(w / im.width, h / im.height)
    nw, nh = round(im.width * scale), round(im.height * scale)
    im = im.resize((nw, nh), Image.LANCZOS)
    x = min(max(round(nw * focal_x - w / 2), 0), nw - w)
    y = min(max(round(nh * focal_y - h / 2), 0), nh - h)
    return im.crop((x, y, x + w, y + h))


def save_webp(im, path, quality=82):
    im.save(path, "WEBP", quality=quality, method=6)
    print(f"{os.path.relpath(path, ROOT)}  {im.width}x{im.height}  {os.path.getsize(path)//1024} KB")


def gradient_overlay(im, top_alpha=0, bottom_alpha=200, color=(5, 8, 16)):
    w, h = im.size
    grad = Image.new("L", (1, h))
    for y in range(h):
        grad.putpixel((0, y), int(top_alpha + (bottom_alpha - top_alpha) * (y / max(h - 1, 1))))
    overlay = Image.new("RGBA", (w, h), color + (0,))
    overlay.putalpha(grad.resize((w, h)))
    im.alpha_composite(overlay)
    return im


# ---------------------------------------------------------------- assets
def make_assets():
    sheet = Image.open(SHEET).convert("RGB")
    panels = {}
    for m in MAPS:
        panel = sheet.crop(m["box"])
        panels[m["key"]] = panel
        card = cover(panel, 640, 400, focal_x=m["focal"])
        card = ImageEnhance.Sharpness(card).enhance(1.15)
        save_webp(card, os.path.join(ASSETS, f"mapa-{m['key']}.webp"), 82)

    hero = Image.open(HERO).convert("RGB")
    portrait = hero.resize((768, 1365), Image.LANCZOS)
    save_webp(portrait, os.path.join(ASSETS, "menu-hero-retrato.webp"), 80)

    # Paisagem: fundo desfocado/escurecido da mesma cena + cena nítida à
    # direita (soldado azul, vermelhos, ponte e túnel inteiros), com
    # transição suave para a zona escura onde assentam os controlos.
    wide = cover(hero.crop((0, 0, hero.width, 1560)), 1280, 720, focal_y=0.42)
    wide = wide.filter(ImageFilter.GaussianBlur(26))
    wide = ImageEnhance.Brightness(wide).enhance(0.52)
    scene = hero.crop((0, 0, hero.width, 1560)).resize((532, 720), Image.LANCZOS)
    mask = Image.new("L", scene.size, 255)
    md = ImageDraw.Draw(mask)
    for x in range(150):
        md.line([(x, 0), (x, 720)], fill=int(255 * x / 150))
    wide.paste(scene, (1280 - 532, 0), mask)
    wide = gradient_overlay(wide.convert("RGBA"), 30, 120).convert("RGB")
    save_webp(wide, os.path.join(ASSETS, "menu-hero-paisagem.webp"), 82)
    return panels


# ------------------------------------------------------- identidade (docs)
def make_identity_previews(panels):
    for m in MAPS:
        W, H, IMG_H = 1280, 800, 588
        canvas = Image.new("RGBA", (W, H), (8, 11, 20, 255))
        img = cover(panels[m["key"]], W, IMG_H, focal_x=m["focal"]).convert("RGBA")
        img = gradient_overlay(img, 70, 150)
        canvas.alpha_composite(img, (0, 0))
        d = ImageDraw.Draw(canvas)
        accent = m["accent"]
        d.rectangle([0, IMG_H, W, IMG_H + 5], fill=accent)
        # badge de origem
        badge = "ARTE GERADA DO PROJETO · NÃO É SCREENSHOT"
        bf = F_BOLD(19)
        tw = d.textlength(badge, font=bf)
        d.rounded_rectangle([W - tw - 52, 26, W - 26, 66], 8, fill=(5, 8, 16, 190),
                            outline=accent, width=2)
        d.text((W - tw - 39, 35), badge, font=bf, fill=(255, 255, 255))
        d.text((42, 30), "STRIKE WAR TEAM", font=F_BLACK(30), fill=(255, 255, 255))
        d.text((44, 66), "IDENTIDADE DO MAPA · MENU PRINCIPAL", font=F_BOLD(17),
               fill=accent)
        # nome + tag sobre a imagem
        d.text((42, IMG_H - 118), m["name"], font=F_BLACK(58), fill=(255, 255, 255),
               stroke_width=2, stroke_fill=(0, 0, 0))
        tagf = F_XBOLD(21)
        tw = d.textlength(m["tag"], font=tagf)
        d.rounded_rectangle([42, IMG_H - 46, 42 + tw + 28, IMG_H - 12], 7,
                            fill=accent)
        d.text((56, IMG_H - 41), m["tag"], font=tagf, fill=(10, 12, 20))
        # barra de informação
        y = IMG_H + 34
        d.text((42, y), "MARCO", font=F_XBOLD(18), fill=accent)
        d.text((150, y - 4), m["landmark"], font=F_BOLD(25), fill=(241, 245, 249))
        d.text((42, y + 52), "CLIMA", font=F_XBOLD(18), fill=accent)
        d.text((150, y + 48), m["clima"], font=F_REG(25), fill=(203, 213, 225))
        d.text((42, y + 108),
               "Painel usado nos cartões do seletor de mapas (src/assets/images/"
               f"mapa-{m['key']}.webp, 640x400).",
               font=F_REG(20), fill=(148, 163, 184))
        out = os.path.join(PREV, f"composicao-identidade-{m['key']}.png")
        canvas.convert("RGB").quantize(colors=256, method=Image.MEDIANCUT).save(out, optimize=True)
        print(f"{os.path.relpath(out, ROOT)}  {W}x{H}  {os.path.getsize(out)//1024} KB")


# ---------------------------------------------------------------- minimapa
def draw_minimap(w, h, ss=4):
    """Réplica PIL do fundo/marcadores de src/components/Minimap.tsx."""
    W, H = w * ss, h * ss
    im = Image.new("RGBA", (W, H), (13, 18, 32, 255))
    d = ImageDraw.Draw(im, "RGBA")
    sx, sy = W / 100.0, H / 100.0

    def X(wx_):
        return (wx_ + 45) / 90 * 100 * sx

    def Y(wz_):
        return (wz_ + 55) / 110 * 100 * sy

    def rect(x1, z1, x2, z2, **kw):
        d.rectangle([X(x1), Y(z1), X(x2), Y(z2)], **kw)

    def ell(cx, cz, rx, **kw):
        d.ellipse([X(cx) - rx * sx, Y(cz) - rx * 0.818 * sy,
                   X(cx) + rx * sx, Y(cz) + rx * 0.818 * sy], **kw)

    rect(-45, -55, 45, 55, fill=(26, 32, 48))
    rect(-45, -55, -37, 55, fill=(30, 39, 57))
    rect(31, -55, 45, 55, fill=(33, 43, 62))
    rect(-11, -55, 11, 55, fill=(52, 60, 82))            # avenida
    rect(-45, -5.2, 45, 5.2, fill=(44, 52, 73))          # transversal
    rect(31, -38, 45, 38, fill=(42, 50, 71, 190))
    rect(-45, -38, -37.2, 38, fill=(42, 50, 71, 190))
    for z in range(-52, 53, 6):                          # faixas da avenida
        if abs(z) >= 7:
            rect(-0.28, z, 0.28, z + 3, fill=(248, 231, 176, 130))
    for x in range(-42, 43, 6):
        if abs(x) >= 13 and not (-35 < x < -23):
            rect(x, -0.28, x + 3, 0.28, fill=(248, 231, 176, 90))
    # bases + hatch + spawns
    rect(-45, -55, 45, -38, fill=(127, 29, 29, 165))
    rect(-45, 38, 45, 55, fill=(29, 78, 216, 150))
    for i in range(-60, 60, 4):
        d.line([X(i), Y(-55), X(i + 17), Y(-38)], fill=(255, 59, 48, 42), width=max(1, ss // 2))
        d.line([X(i), Y(55), X(i + 17), Y(38)], fill=(46, 144, 255, 42), width=max(1, ss // 2))
    for spawns, col in [([(0, -42), (-7, -46), (7, -46), (16, -43)], (255, 138, 128)),
                        ([(0, 42), (-7, 46), (7, 46), (-16, 43)], (142, 201, 255))]:
        for cx, cz in spawns:
            ell(cx, cz, 2.5, outline=col + (190,), width=max(1, ss // 2))
            ell(cx, cz, 0.8, fill=col)
    # secreta ténue + túnel + subterrâneo
    rect(-36.6, -34, -34.2, 22.5, fill=(245, 158, 11, 20),
         outline=(245, 158, 11, 110), width=max(1, ss // 2))
    rect(-33.5, -30, -24.5, 30, fill=(58, 42, 28), outline=(217, 119, 6), width=ss)
    rect(-32.6, -29, -25.4, 29, outline=(251, 191, 36, 140), width=max(1, ss // 2))
    for z in (-30, 30):
        rect(-34.1, z - 1.1, -23.9, z + 1.1, fill=(148, 163, 184))
        rect(-32.8, z - 0.55, -25.2, z + 0.55, fill=(15, 10, 6))
    rect(6, -22, 10, 22, fill=(18, 74, 99), outline=(56, 189, 248), width=ss)
    # ruínas + casas
    for cx, cz in [(40, 31), (40, -31)]:
        rect(cx - 3.9, cz - 4.3, cx + 3.9, cz + 4.3, fill=(58, 47, 40, 185),
             outline=(138, 106, 82), width=max(1, ss // 2))
    for hx, hz, hw, hd, col in [(22, 18, 11, 10, (194, 109, 72)), (22, -18, 11, 10, (184, 126, 82)),
                                (-17, 18, 8.5, 9, (143, 107, 88)), (-17, -18, 8.5, 9, (153, 101, 78))]:
        rect(hx - hw / 2 + 0.6, hz - hd / 2 + 0.8, hx + hw / 2 + 0.6, hz + hd / 2 + 0.8,
             fill=(0, 0, 0, 90))
        rect(hx - hw / 2, hz - hd / 2, hx + hw / 2, hz + hd / 2, fill=col,
             outline=(28, 20, 16), width=ss)
        rect(hx - hw / 2 + 1, hz - hd / 2 + 1, hx + hw / 2 - 1, hz + hd / 2 - 1,
             fill=(110, 69, 52), outline=(59, 51, 48), width=max(1, ss // 2))
        d.line([X(hx - hw / 2 + 1.6), Y(hz), X(hx + hw / 2 - 1.6), Y(hz)],
               fill=(0, 0, 0, 90), width=max(1, ss // 2))
    for z in (18, -18):  # escadas de telhado este
        rect(27.65, z - 5.1 if z > 0 else z - 5.1, 30.2, z + 4.5 if z > 0 else z + 5.1,
             fill=(100, 116, 139), outline=(30, 41, 59), width=max(1, ss // 2))
    # coberturas (subset representativo do mapData)
    cars = [(9.2, 27.5, (59, 110, 165)), (-9.5, -26, (166, 58, 58)), (-5.2, 10.5, (217, 119, 6)),
            (-4.2, -11, (71, 85, 105)), (39.2, 9.5, (234, 179, 8)), (-39.2, 16, (2, 132, 199)),
            (-39.2, -16, (75, 85, 99)), (-8.8, 31.5, (91, 122, 153)), (8.8, -31.5, (138, 90, 59)),
            (39, -16, (63, 98, 18)), (-29, 7.5, (124, 45, 18))]
    for cx, cz, col in cars:
        d.rounded_rectangle([X(cx) - 1.15 * sx, Y(cz) - 2.45 * 0.818 * sy,
                             X(cx) + 1.15 * sx, Y(cz) + 2.45 * 0.818 * sy],
                            radius=ss, fill=col, outline=(11, 15, 22), width=max(1, ss // 2))
        d.rectangle([X(cx) - 0.9 * sx, Y(cz) - 1.15 * 0.818 * sy,
                     X(cx) + 0.9 * sx, Y(cz) + 0.75 * 0.818 * sy], fill=(16, 24, 38))
    crates = [(-5.5, 33), (5.5, 33), (5.5, -33), (-5.5, -33), (-3.2, 0), (2.8, 0.5),
              (26, 0), (39, -8.5), (-39.5, 0), (-27.2, -10.5), (-31, -19), (-30.8, 18.5),
              (33, 23.5), (33, -23.5)]
    for cx, cz in crates:
        rect(cx - 1, cz - 1, cx + 1, cz + 1, fill=(110, 96, 58),
             outline=(20, 26, 18), width=max(1, ss // 2))
        d.line([X(cx - 1), Y(cz - 1), X(cx + 1), Y(cz + 1)], fill=(20, 26, 18, 170),
               width=max(1, ss // 2))
        d.line([X(cx + 1), Y(cz - 1), X(cx - 1), Y(cz + 1)], fill=(20, 26, 18, 170),
               width=max(1, ss // 2))
    barriers = [(-11, 36, 3.4, 0.7), (11, 36, 3.4, 0.7), (-11, -36, 3.4, 0.7),
                (11, -36, 3.4, 0.7), (0, 16, 3.6, 0.75), (0, -16, 3.6, 0.75),
                (38.5, 0, 0.75, 3.4), (-25, 42, 3.6, 0.75), (25, -42, 3.6, 0.75)]
    for cx, cz, bw, bd in barriers:
        rect(cx - bw / 2, cz - bd / 2, cx + bw / 2, cz + bd / 2, fill=(203, 213, 225),
             outline=(51, 65, 85), width=max(1, ss // 2))
    for cx, cz in [(-12, 27), (15.8, 32.5), (15.8, -32.5), (-12, -27), (35, 26),
                   (35, -26), (-41, 34), (-41, -34)]:
        ell(cx, cz, 1.9, fill=(20, 83, 45))
        ell(cx - 0.5, cz - 0.5, 1.2, fill=(34, 197, 94, 140))
    for cx, cz in [(-10.5, 18), (11.4, 18), (-10.5, -18), (11.4, -18), (37, 16), (37, -16)]:
        ell(cx, cz, 1.7, fill=(251, 191, 36, 42))
        ell(cx, cz, 0.55, fill=(253, 230, 138))
    # ponte
    rect(-21.5, -3.8, 21.5, 3.8, fill=(85, 99, 124), outline=(203, 213, 225), width=ss)
    for zz in (-3.05, 3.05):
        d.line([X(-21.5), Y(zz), X(21.5), Y(zz)], fill=(251, 191, 36), width=ss)
    for x in (-18.5, -15.5, 15.5, 18.5):
        d.line([X(x), Y(-1.9), X(x + (1.7 if x < 0 else -1.7)), Y(0), X(x), Y(1.9)],
               fill=(226, 232, 240, 200), width=ss)
    # grelha tática
    for gx in range(0, 101, 10):
        d.line([gx * sx, 0, gx * sx, H], fill=(147, 197, 253, 26), width=1)
    for gy in range(0, 101, 10):
        d.line([0, gy * sy, W, gy * sy], fill=(147, 197, 253, 26), width=1)
    # rótulos
    def label(cx, cz, text, size, fill, rotate=0, pill=False):
        f = F_XBOLD(max(8, int(size * H / 100)))
        tw = d.textlength(text, font=f)
        th = size * H / 100
        if pill:
            d.rounded_rectangle([X(cx) - tw / 2 - 3.4 * sx, Y(cz) - th * 0.72,
                                 X(cx) + tw / 2 + 3.4 * sx, Y(cz) + th * 0.72],
                                radius=th * 0.55, fill=(11, 18, 32, 215),
                                outline=(251, 191, 36), width=max(1, ss // 2))
        if rotate:
            tmp = Image.new("RGBA", (int(tw) + 8, int(th * 1.6)), (0, 0, 0, 0))
            ImageDraw.Draw(tmp).text((4, 2), text, font=f, fill=fill)
            tmp = tmp.rotate(rotate, expand=True, resample=Image.BICUBIC)
            im.alpha_composite(tmp, (int(X(cx) - tmp.width / 2), int(Y(cz) - tmp.height / 2)))
        else:
            d.text((X(cx) - tw / 2, Y(cz) - th * 0.62), text, font=f, fill=fill)

    label(-2.5, 0, "PONTE", 4.6, (253, 230, 138), pill=True)
    label(-29, 0, "TÚNEL", 4.6, (251, 191, 36), rotate=90)
    label(8, 0, "SUBTERRÂNEO", 3.9, (186, 230, 253), rotate=90)
    for letter, cx, col in [("A", 40.5, (251, 191, 36)), ("B", -41, (56, 189, 248))]:
        ell(cx, 0, 4.6, fill=(11, 18, 32, 190), outline=col, width=ss)
        label(cx, 0.4, letter, 6.8, col)
    # saúde + baús
    for cx, cz in [(0, 4), (-29, -2), (8, 0), (35.5, 0)]:
        ell(cx, cz, 2.25, fill=(6, 78, 59), outline=(110, 231, 183), width=max(1, ss // 2))
        d.line([X(cx) - 1.25 * sx, Y(cz), X(cx) + 1.25 * sx, Y(cz)],
               fill=(167, 243, 208), width=ss)
        d.line([X(cx), Y(cz) - 1.02 * sy, X(cx), Y(cz) + 1.02 * sy],
               fill=(167, 243, 208), width=ss)
    for cx, cz in [(24.8, 19.2), (-18.8, -19.2), (-31.8, 0), (8, -8.5)]:
        d.polygon([(X(cx), Y(cz) - 2.6 * sy), (X(cx) + 2.45 * sx, Y(cz)),
                   (X(cx), Y(cz) + 2.13 * sy), (X(cx) - 2.45 * sx, Y(cz))],
                  fill=(245, 158, 11), outline=(255, 247, 214), width=max(1, ss // 2))
    # marcadores de exemplo
    BLUE, RED = (46, 144, 255), (255, 59, 48)

    def marker(cx, cz, col, r, kind, yaw_deg=0):
        if kind == "enemy":
            ell(cx, cz, 7.6, outline=col + (150,), width=ss)
        if kind == "recent":
            for a in range(0, 360, 24):
                x1 = X(cx) + 5.9 * sx * math.cos(math.radians(a))
                y1 = Y(cz) + 4.83 * sy * math.sin(math.radians(a))
                x2 = X(cx) + 5.9 * sx * math.cos(math.radians(a + 13))
                y2 = Y(cz) + 4.83 * sy * math.sin(math.radians(a + 13))
                d.line([x1, y1, x2, y2], fill=col + (220,), width=ss)
        ell(cx, cz, r + 1.7, fill=col + (70,))
        ell(cx, cz, r + 1.15, fill=(5, 7, 12, 160))
        ell(cx, cz, r, fill=col, outline=(255, 255, 255), width=ss)
        a = math.radians(yaw_deg - 90)
        tip = (X(cx) + (r + 1.7) * sx * math.cos(a), Y(cz) + (r + 1.7) * 0.818 * sy * math.sin(a))
        perp = (-math.sin(a), math.cos(a))
        bx = X(cx) + (r + 0.1) * sx * math.cos(a)
        by = Y(cz) + (r + 0.1) * 0.818 * sy * math.sin(a)
        base = [(bx + perp[0] * 1.15 * sx, by + perp[1] * 0.94 * sy),
                (bx - perp[0] * 1.15 * sx, by - perp[1] * 0.94 * sy)]
        d.polygon([tip, base[0], base[1]], fill=(255, 255, 255),
                  outline=(5, 7, 12), width=max(1, ss // 2))
        ell(cx - r * 0.3, cz - r * 0.37, r * 0.34, fill=(255, 255, 255, 235))

    marker(14, 24, BLUE, 3.6, "ally", -30)
    marker(-18, 30, BLUE, 3.6, "ally", 20)
    marker(24, -8, RED, 4.0, "enemy", 160)
    marker(-6, -24, RED, 4.0, "enemy", 190)
    marker(34, -20, RED, 4.0, "recent", 210)
    # jogador: cone + anel + seta
    px, pz, yaw = -2, 13, -18
    a = math.radians(yaw - 90)
    cone = [(X(px), Y(pz))]
    for da in (-26, 26):
        aa = a + math.radians(da)
        cone.append((X(px) + 12.5 * sx * math.cos(aa), Y(pz) + 10.2 * sy * math.sin(aa)))
    d.polygon(cone, fill=BLUE + (52,), outline=BLUE + (120,))
    ell(px, pz, 7.9, fill=BLUE + (56,))
    ell(px, pz, 7.0, outline=(5, 7, 12, 150), width=max(2, int(H * 0.024)))
    ell(px, pz, 7.0, outline=(255, 255, 255), width=ss)
    pts = []
    for lx, lz in [(0, -5.4), (4.6, 4.1), (0, 2.1), (-4.6, 4.1)]:
        ca, sa = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
        pts.append((X(px) + (lx * ca - lz * sa) * sx, Y(pz) + (lx * sa + lz * ca) * 0.818 * sy))
    d.polygon(pts, fill=BLUE, outline=(255, 255, 255), width=ss)
    # moldura + cantos
    d.rectangle([ss * 0.7, ss * 0.7, W - ss * 0.7, H - ss * 0.7],
                outline=(226, 232, 240, 130), width=max(1, ss // 2))
    cl = 3.2 * sx
    for cx, cy, dx, dy in [(0, 0, 1, 1), (W, 0, -1, 1), (0, H, 1, -1), (W, H, -1, -1)]:
        col = (251, 191, 36) if cy == 0 else (103, 232, 249)
        d.line([cx + dx * 2, cy + dy * 2, cx + dx * cl, cy + dy * 2], fill=col, width=ss)
        d.line([cx + dx * 2, cy + dy * 2, cx + dx * 2, cy + dy * cl], fill=col, width=ss)
    # VERM + bússola + legenda
    f = F_XBOLD(max(8, int(H * 0.062)))
    d.ellipse([4 * sx, 3.4 * sy, 6.4 * sx, 5.6 * sy], fill=RED, outline=(255, 255, 255),
              width=max(1, ss // 2))
    d.text((7.4 * sx, 2.6 * sy), "VERM", font=f, fill=(252, 165, 165),
           stroke_width=ss // 2, stroke_fill=(0, 0, 0))
    bcx, bcy, br = W - 7.5 * sx, 7.5 * sy, 6.2 * sx
    d.ellipse([bcx - br, bcy - br, bcx + br, bcy + br], fill=(0, 0, 0, 150),
              outline=(253, 230, 138, 160), width=max(1, ss // 2))
    d.polygon([(bcx, bcy - br * 0.82), (bcx + br * 0.42, bcy - br * 0.05),
               (bcx, bcy - br * 0.3), (bcx - br * 0.42, bcy - br * 0.05)],
              fill=(251, 191, 36), outline=(69, 26, 3))
    nf = F_XBOLD(max(7, int(H * 0.068)))
    d.text((bcx - d.textlength("N", font=nf) / 2, bcy + br * 0.08), "N", font=nf,
           fill=(253, 230, 138))
    lh = 11.5 * sy
    grad = Image.new("RGBA", (W, int(lh)), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    for i in range(int(lh)):
        gd.line([(0, i), (W, i)], fill=(0, 0, 0, int(90 + 140 * i / max(lh - 1, 1))))
    im.alpha_composite(grad, (0, int(H - lh)))
    lf = F_XBOLD(max(8, int(H * 0.056)))
    ly = H - lh + lh * 0.24
    d.polygon([(5 * sx, ly + lh * 0.52), (8.2 * sx, ly - lh * 0.05),
               (11.4 * sx, ly + lh * 0.52), (8.2 * sx, ly + lh * 0.3)],
              fill=BLUE, outline=(255, 255, 255), width=max(1, ss // 2))
    d.text((12.6 * sx, ly), "TU", font=lf, fill=(255, 255, 255))
    for text, col, fx in [("AZUL", BLUE, 0.42), ("VERM", RED, 0.985)]:
        cx = W * fx - (d.textlength(text, font=lf) + (5.6 * sx if w >= 100 else 0) if text == "VERM" else 0)
        if w >= 100:
            d.ellipse([cx, ly + lh * 0.06, cx + 4.6 * sx, ly + lh * 0.06 + 4.6 * sx],
                      fill=col, outline=(255, 255, 255), width=max(1, ss // 2))
            cx += 5.6 * sx
        d.text((cx, ly), text, font=lf,
               fill=(147, 197, 253) if text == "AZUL" else (252, 165, 165))
    return im.resize((w, h), Image.LANCZOS)


def make_minimap_preview():
    W, H = 1600, 920
    canvas = Image.new("RGBA", (W, H), (9, 12, 22, 255))
    d = ImageDraw.Draw(canvas)
    d.text((48, 36), "MINIMAPA TÁTICO — FUNDO DETALHADO", font=F_BLACK(42),
           fill=(255, 255, 255))
    d.text((50, 92), "Composição PIL que replica a geometria/cores de Minimap.tsx "
                     "(não é screenshot) · mesma identidade azul/vermelho do menu",
           font=F_REG(21), fill=(148, 163, 184))
    phone = draw_minimap(304, 372)
    pc = draw_minimap(396, 483)
    canvas.alpha_composite(phone, (60, 170))
    canvas.alpha_composite(draw_minimap(76, 93), (60, 600))
    d.text((60, 552), "Telemóvel 76×93 (×4) · real abaixo", font=F_BOLD(20),
           fill=(226, 232, 240))
    canvas.alpha_composite(pc, (450, 150))
    canvas.alpha_composite(draw_minimap(132, 161), (450, 690))
    d.text((450, 642), "PC 132×161 (×3) · real abaixo", font=F_BOLD(20),
           fill=(226, 232, 240))
    notes = [
        ("FUNDO", "ruas com faixas/passadeiras, quarteirões,"),
        ("", "casas com telhado/portas/janelas, coberturas reais"),
        ("ROTAS", "PONTE com rampas e rails · TÚNEL oeste com portais ·"),
        ("", "SUBTERRÂNEO ciano · secreta só como pista ténue"),
        ("ZONAS", "A Praça Este / B Beco Oeste · bases AZUL/VERM"),
        ("", "com hatch, linha de portão e pads de spawn · bússola N"),
        ("TU", "seta da cor da equipa + anel branco + cone de visão"),
        ("AZUL", "aliados sempre visíveis, com risco de direção"),
        ("VERM", "inimigos avistados (pulso) ou recentes (3 s)"),
        ("", "(anel tracejado a desvanecer na última posição vista)"),
        ("EXTRA", "postos de saúde (+) e baús (losango) reais"),
    ]
    y = 176
    for head, line in notes:
        if head:
            d.text((920, y), head, font=F_XBOLD(20), fill=(251, 191, 36))
        d.text((1024, y), line, font=F_REG(19), fill=(203, 213, 225))
        y += 38
    d.rounded_rectangle([920, y + 16, 1552, y + 118], 12, fill=(19, 26, 41),
                        outline=(51, 65, 85), width=2)
    d.text((944, y + 34), "Tamanho no ecrã inalterado (76×93 telemóvel,",
           font=F_BOLD(20), fill=(241, 245, 249))
    d.text((944, y + 64), "132×161 PC) — detalhe sem tapar o jogo.",
           font=F_BOLD(20), fill=(241, 245, 249))
    out = os.path.join(PREV, "minimapa.png")
    canvas.convert("RGB").quantize(colors=256, method=Image.MEDIANCUT).save(out, optimize=True)
    print(f"{os.path.relpath(out, ROOT)}  {W}x{H}  {os.path.getsize(out)//1024} KB")


# ------------------------------------------------------------- menu (docs)
def make_menu_preview():
    W, H = 1600, 1020
    canvas = Image.new("RGBA", (W, H), (9, 12, 22, 255))
    d = ImageDraw.Draw(canvas)
    d.text((48, 32), "MENU PRINCIPAL — HERO + MAPAS", font=F_BLACK(42),
           fill=(255, 255, 255))
    d.text((50, 88), "Composição com os assets reais do menu (não é screenshot) · "
                     "retrato no telemóvel, paisagem no PC/horizontal",
           font=F_REG(21), fill=(148, 163, 184))
    hero_p = Image.open(os.path.join(ASSETS, "menu-hero-retrato.webp")).convert("RGBA")
    hero_w = Image.open(os.path.join(ASSETS, "menu-hero-paisagem.webp")).convert("RGBA")
    cards = {m["key"]: Image.open(os.path.join(ASSETS, f"mapa-{m['key']}.webp")).convert("RGBA")
             for m in MAPS}

    # telemóvel
    px, py, pw, ph = 60, 150, 400, 820
    phone = cover(hero_p, pw, ph, focal_y=0.32)
    phone = gradient_overlay(phone, 60, 235)
    pd = ImageDraw.Draw(phone)
    pd.text((24, 26), "STRIKE WAR TEAM", font=F_BLACK(34), fill=(255, 255, 255),
            stroke_width=1, stroke_fill=(0, 0, 0))
    pd.text((26, 68), "4V4 TÁTICO · PONTE, TÚNEL & CASAS", font=F_BOLD(15),
            fill=(251, 191, 36))
    pd.rounded_rectangle([20, 470, pw - 20, 742], 16, fill=(12, 17, 27, 232),
                         outline=(255, 255, 255, 60), width=2)
    pd.text((38, 488), "ESCOLHER ARENA / MAPA TÁTICO", font=F_XBOLD(15),
            fill=(148, 163, 184))
    for i, m in enumerate(MAPS[:4]):
        cx = 38 + (i % 2) * 172
        cy = 518 + (i // 2) * 104
        thumb = cover(cards[m["key"]], 160, 62, focal_x=m["focal"])
        phone.alpha_composite(thumb, (cx, cy))
        pd.rectangle([cx, cy + 59, cx + 160, cy + 62], fill=m["accent"])
        pd.text((cx + 2, cy + 66), m["name"][:18], font=F_XBOLD(14),
                fill=(255, 255, 255))
    pd.rounded_rectangle([20, 756, pw - 20, 802], 12, fill=(37, 99, 235))
    pd.text((pw / 2 - pd.textlength("JOGAR AGORA", font=F_BLACK(26)) / 2, 764),
            "JOGAR AGORA", font=F_BLACK(26), fill=(255, 255, 255))
    canvas.alpha_composite(phone, (px, py))
    d.rounded_rectangle([px - 4, py - 4, px + pw + 4, py + ph + 4], 22,
                        outline=(100, 116, 139), width=3)
    d.text((px, py + ph + 14), "Telemóvel (retrato)", font=F_BOLD(20),
           fill=(226, 232, 240))

    # PC / horizontal
    qx, qy, qw, qh = 540, 150, 1000, 620
    pcimg = cover(hero_w, qw, qh)
    pcimg = gradient_overlay(pcimg, 40, 190)
    qd = ImageDraw.Draw(pcimg)
    qd.text((36, 30), "STRIKE WAR TEAM", font=F_BLACK(46), fill=(255, 255, 255),
            stroke_width=1, stroke_fill=(0, 0, 0))
    qd.text((38, 86), "4V4 TÁTICO · BAIRRO AO ENTARDECER", font=F_BOLD(17),
            fill=(251, 191, 36))
    qd.rounded_rectangle([36, 300, 700, 584], 16, fill=(12, 17, 27, 235),
                         outline=(255, 255, 255, 60), width=2)
    qd.text((58, 318), "ESCOLHER ARENA / MAPA TÁTICO", font=F_XBOLD(16),
            fill=(148, 163, 184))
    for i, m in enumerate(MAPS):
        cx = 58 + (i % 3) * 208
        cy = 348 + (i // 3) * 112
        thumb = cover(cards[m["key"]], 196, 70, focal_x=m["focal"])
        pcimg.alpha_composite(thumb, (cx, cy))
        qd.rectangle([cx, cy + 67, cx + 196, cy + 70], fill=m["accent"])
        qd.text((cx + 2, cy + 74), m["name"][:22], font=F_XBOLD(14),
                fill=(255, 255, 255))
        qd.text((cx + 2, cy + 92), m["landmark"].split("+")[0].split(",")[0][:30],
                font=F_REG(12), fill=(251, 191, 36))
    canvas.alpha_composite(pcimg, (qx, qy))
    d.rounded_rectangle([qx - 4, qy - 4, qx + qw + 4, qy + qh + 4], 18,
                        outline=(100, 116, 139), width=3)
    d.text((qx, qy + qh + 14), "PC / horizontal (paisagem)", font=F_BOLD(20),
           fill=(226, 232, 240))
    d.text((qx, qy + qh + 58),
           "Hero escurecido atrás dos painéis; cartões com painel, marco e clima",
           font=F_REG(20), fill=(148, 163, 184))
    d.text((qx, qy + qh + 88),
           "de cada mapa. Botões e controlos ficam sobre superfícies opacas.",
           font=F_REG(20), fill=(148, 163, 184))
    out = os.path.join(PREV, "menu-principal.png")
    canvas.convert("RGB").quantize(colors=256, method=Image.MEDIANCUT).save(out, optimize=True)
    print(f"{os.path.relpath(out, ROOT)}  {W}x{H}  {os.path.getsize(out)//1024} KB")


# ----------------------------------------------------------------- loading
def make_loading_assets():
    """Cena central da imagem de loading (sem os painéis/texto gerados:
    nomes fictícios e mapas que não existem ficam de fora)."""
    im = Image.open(LOADING).convert("RGB")
    scene = im.crop((645, 190, 1360, 1075))  # ponte, túnel, azul vs vermelho
    portrait = cover(scene, 768, 1024, focal_y=0.45)
    save_webp(portrait, os.path.join(ASSETS, "loading-mapa-retrato.webp"), 80)
    wide = cover(scene, 1280, 720, focal_y=0.42)
    wide = wide.filter(ImageFilter.GaussianBlur(24))
    wide = ImageEnhance.Brightness(wide).enhance(0.8)
    sharp = scene.resize((582, 720), Image.LANCZOS)
    mask = Image.new("L", sharp.size, 255)
    md = ImageDraw.Draw(mask)
    for x in range(130):
        md.line([(x, 0), (x, 720)], fill=int(255 * x / 130))
        md.line([(581 - x, 0), (581 - x, 720)], fill=int(255 * x / 130))
    wide.paste(sharp, ((1280 - 582) // 2, 0), mask)
    wide = gradient_overlay(wide.convert("RGBA"), 15, 95).convert("RGB")
    save_webp(wide, os.path.join(ASSETS, "loading-mapa-paisagem.webp"), 82)


def make_loading_preview():
    W, H = 1600, 1020
    canvas = Image.new("RGBA", (W, H), (9, 12, 22, 255))
    d = ImageDraw.Draw(canvas)
    d.text((48, 32), "LOADING DO MAPA — APÓS SELECIONAR", font=F_BLACK(42),
           fill=(255, 255, 255))
    d.text((50, 88), "Composição com os assets reais do loading (não é screenshot) · "
                     "nome do mapa, dica e progresso vêm da UI",
           font=F_REG(21), fill=(148, 163, 184))
    retrato = Image.open(os.path.join(ASSETS, "loading-mapa-retrato.webp")).convert("RGBA")
    paisagem = Image.open(os.path.join(ASSETS, "loading-mapa-paisagem.webp")).convert("RGBA")
    industrial = Image.open(os.path.join(ASSETS, "mapa-industrial.webp")).convert("RGBA")

    def loading_ui(img, map_name, tip, progress, big=False):
        img = gradient_overlay(img, 45, 215)
        dd = ImageDraw.Draw(img)
        w, h = img.size
        dd.text((36, 30), "STRIKE WAR TEAM", font=F_BLACK(40 if big else 30),
                fill=(255, 255, 255), stroke_width=1, stroke_fill=(0, 0, 0))
        # cartão do mapa selecionado
        thumb = cover(industrial, 300 if big else 220, 110 if big else 84)
        tx, ty = (36, 110) if big else (28, 92)
        img.alpha_composite(thumb, (tx, ty))
        dd.rectangle([tx, ty + thumb.height - 4, tx + thumb.width, ty + thumb.height],
                     fill=(56, 189, 248))
        dd.text((tx, ty + thumb.height + 10), map_name, font=F_BLACK(30 if big else 24),
                fill=(255, 255, 255), stroke_width=1, stroke_fill=(0, 0, 0))
        dd.text((tx, ty + thumb.height + (52 if big else 44)),
                "HANGAR FECHADO · CQC", font=F_XBOLD(15), fill=(56, 189, 248))
        # painel inferior: dica + barra
        py = h - (168 if big else 150)
        dd.rounded_rectangle([28, py, w - 28, h - 28], 16, fill=(8, 11, 20, 238),
                             outline=(255, 255, 255, 70), width=2)
        dd.text((52, py + 20), "DICA", font=F_XBOLD(15), fill=(251, 191, 36))
        dd.text((52, py + 42), tip, font=F_BOLD(19 if big else 16),
                fill=(241, 245, 249))
        by = py + (92 if big else 84)
        dd.text((52, by - 6), "A CARREGAR", font=F_XBOLD(16), fill=(203, 213, 225))
        pct = f"{progress}%"
        dd.text((w - 52 - dd.textlength(pct, font=F_BLACK(30)), by - 16), pct,
                font=F_BLACK(30), fill=(251, 146, 60))
        dd.rounded_rectangle([52, by + 26, w - 52, by + 40], 7, fill=(30, 41, 59))
        dd.rounded_rectangle([52, by + 26, 52 + (w - 104) * progress / 100, by + 40],
                             7, fill=(249, 115, 22))
        return img

    phone = loading_ui(cover(retrato, 400, 820, focal_y=0.4),
                       "COMPLEXO INDUSTRIAL",
                       "Ponte e contentores = cobertura.",
                       67)
    canvas.alpha_composite(phone, (60, 150))
    d.rounded_rectangle([56, 146, 464, 974], 22, outline=(100, 116, 139), width=3)
    d.text((60, 982), "Telemóvel (retrato)", font=F_BOLD(20), fill=(226, 232, 240))

    pcimg = loading_ui(cover(paisagem, 1000, 620), "COMPLEXO INDUSTRIAL",
                       "Usa a ponte e os contentores como cobertura; ouve os passos no hangar.",
                       67, big=True)
    canvas.alpha_composite(pcimg, (540, 150))
    d.rounded_rectangle([536, 146, 1544, 774], 18, outline=(100, 116, 139), width=3)
    d.text((540, 786), "PC / horizontal (paisagem)", font=F_BOLD(20),
           fill=(226, 232, 240))
    d.text((540, 826), "Cena recortada da imagem gerada (ponte/túnel, azul vs vermelho),",
           font=F_REG(20), fill=(148, 163, 184))
    d.text((540, 856), "sem os painéis nem textos fictícios da imagem original.",
           font=F_REG(20), fill=(148, 163, 184))
    out = os.path.join(PREV, "loading-mapa.png")
    canvas.convert("RGB").quantize(colors=256, method=Image.MEDIANCUT).save(out, optimize=True)
    print(f"{os.path.relpath(out, ROOT)}  {W}x{H}  {os.path.getsize(out)//1024} KB")


if __name__ == "__main__":
    random.seed(7)
    panels = make_assets()
    make_identity_previews(panels)
    make_minimap_preview()
    make_menu_preview()
    make_loading_assets()
    make_loading_preview()
