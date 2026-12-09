#!/usr/bin/env python3
"""Previews esquemáticos (composições PIL, NÃO screenshots) de:
caixa mistério, escudo, vida central, cobertura GTA e zoom ADS.
Valores/coordenadas reais de src/game/pickups.ts e mapData.ts."""
from PIL import Image, ImageDraw, ImageFont
import os

OUT = os.path.dirname(os.path.abspath(__file__))
W, H = 960, 640
BG = (13, 17, 26)
PANEL = (22, 28, 42)
WHITE = (241, 245, 249)
MUTED = (148, 163, 184)


def font(size, bold=True):
    paths = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold
        else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for p in paths:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def base(title, subtitle):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img, "RGBA")
    d.rounded_rectangle([24, 24, W - 24, H - 24], 18, fill=PANEL, outline=(51, 65, 85), width=2)
    d.text((48, 44), title, font=font(34), fill=WHITE)
    d.text((48, 90), subtitle, font=font(19, False), fill=MUTED)
    d.text((48, H - 58), "COMPOSIÇÃO ESQUEMÁTICA — não é screenshot do jogo",
           font=font(15), fill=(251, 191, 36))
    return img, d


def soldier(d, x, y, scale=1.0, color=(59, 130, 246), crouch=False):
    h = (86 if crouch else 118) * scale
    d.ellipse([x - 16 * scale, y - h, x + 16 * scale, y - h + 32 * scale], fill=(226, 232, 240))
    d.rounded_rectangle([x - 24 * scale, y - h + 34 * scale, x + 24 * scale, y - 34 * scale],
                        10, fill=color)
    d.line([x - 14 * scale, y - 34 * scale, x - 18 * scale, y], fill=color, width=int(13 * scale))
    d.line([x + 14 * scale, y - 34 * scale, x + 20 * scale, y], fill=color, width=int(13 * scale))
    # arma a apontar para a direita
    d.line([x + 10 * scale, y - h + 52 * scale, x + 74 * scale, y - h + 46 * scale],
           fill=(15, 23, 42), width=int(9 * scale))


def save(img, name):
    img.quantize(colors=256).save(os.path.join(OUT, name), optimize=True)
    print(name)


# 1) Caixa mistério
img, d = base("CAIXA MISTÉRIO", "E / botão ABRIR · canal 0,55 s · cooldown 45 s · raridade anunciada")
d.polygon([(480, 210), (610, 300), (480, 390), (350, 300)], fill=(120, 72, 20), outline=(251, 191, 36), width=4)
d.polygon([(350, 300), (480, 390), (480, 500), (350, 410)], fill=(92, 52, 14), outline=(251, 191, 36), width=3)
d.polygon([(610, 300), (480, 390), (480, 500), (610, 410)], fill=(146, 90, 26), outline=(251, 191, 36), width=3)
d.polygon([(480, 150), (512, 205), (480, 260), (448, 205)], fill=(251, 191, 36))
for i, (label, col) in enumerate([
        ("COMUM 55% · 15 PTS/XP · escudo · frag", (251, 191, 36)),
        ("RARO 30% · 30 PTS/XP · escudo · frag+fumo", (56, 189, 248)),
        ("ÉPICO 12% · 55 PTS · SCAR-H temp. 35 s", (167, 139, 250)),
        ("LENDÁRIO 3% · 90 PTS · Bazuca temp. 45 s", (244, 114, 182))]):
    y = 452 + i * 30
    d.rounded_rectangle([64, y, 470, y + 24], 8, fill=(15, 23, 42), outline=col, width=2)
    d.text((76, y + 4), label, font=font(15), fill=WHITE)
d.text((560, 470), "Sem desbloqueios\npermanentes:\nnão parte a loja/XP", font=font(18, False), fill=MUTED)
save(img, "composicao-caixa-misterio.png")

# 2) Escudo
img, d = base("ESCUDO DE ENERGIA", "Pickup +40 (máx. 50) · cooldown 30 s · bolha ciano no soldado + barra no HUD")
soldier(d, 330, 500, 1.5)
d.ellipse([215, 235, 445, 515], outline=(34, 211, 238), width=5)
d.ellipse([228, 248, 432, 502], outline=(34, 211, 238, 90), width=14)
d.polygon([(660, 250), (720, 330), (660, 410), (600, 330)], fill=(34, 211, 238), outline=(165, 243, 252), width=3)
d.ellipse([585, 440, 735, 478], outline=(34, 211, 238), width=4)
d.text((575, 495), "pickup (avenida,\n2 pontos simétricos)", font=font(17, False), fill=MUTED)
d.rounded_rectangle([120, 535, 520, 565], 10, fill=(8, 51, 68), outline=(34, 211, 238), width=2)
d.rounded_rectangle([120, 535, 440, 565], 10, fill=(34, 211, 238))
d.text((132, 541), "ESCUDO 40/50", font=font(17), fill=(8, 47, 73))
d.text((545, 538), "absorve 65% · headshot 40% · explosão 80%", font=font(16, False), fill=MUTED)
save(img, "composicao-escudo.png")

# 3) Vida central
img, d = base("VIDA CENTRAL · PONTE", "Meio do mapa (0, 3,4, -2,2) · +55 vida · +15 colete · cooldown 20 s")
# ponte vista de lado
d.rectangle([80, 400, 880, 432], fill=(71, 85, 105))
for x in range(100, 880, 90):
    d.rectangle([x, 432, x + 16, 520], fill=(51, 65, 85))
d.rectangle([80, 520, 880, 548], fill=(30, 41, 59))
d.text((400, 522), "avenida / túnel por baixo", font=font(16, False), fill=MUTED)
# carro central
d.rounded_rectangle([560, 345, 760, 402], 14, fill=(185, 28, 28))
d.rounded_rectangle([610, 315, 715, 352], 12, fill=(127, 29, 29))
for cx in (600, 720):
    d.ellipse([cx - 22, 382, cx + 22, 426], fill=(15, 23, 42), outline=(148, 163, 184), width=3)
# farol + cruz
d.rectangle([452, 150, 508, 400], fill=(16, 185, 129, 60))
d.rectangle([462, 235, 498, 345], fill=(16, 185, 129))
d.rectangle([425, 272, 535, 308], fill=(16, 185, 129))
d.ellipse([405, 392, 555, 420], outline=(110, 231, 183), width=4)
soldier(d, 250, 400, 1.1)
soldier(d, 830, 400, 1.1, color=(239, 68, 68))
d.text((96, 180), "AZUL", font=font(20), fill=(96, 165, 250))
d.text((800, 180), "VERMELHO", font=font(20), fill=(248, 113, 113))
d.text((330, 130), "disputada e exposta:\nquem controla o meio, cura", font=font(18, False), fill=MUTED)
save(img, "composicao-vida-central.png")

# 4) Cobertura GTA
img, d = base("COBERTURA ESTILO GTA", "X / botão COBERTURA · desliza ao longo da parede · mirar/disparar espreita")
# parede alta
d.rectangle([430, 170, 520, 520], fill=(100, 116, 139), outline=(148, 163, 184), width=3)
for y in range(210, 520, 52):
    d.line([430, y, 520, y], fill=(71, 85, 105), width=3)
d.rectangle([80, 520, 880, 548], fill=(30, 41, 59))
soldier(d, 385, 520, 1.35)
d.text((150, 250), "encostado:\ncorpo protegido", font=font(19, False), fill=(110, 231, 183))
d.line([300, 300, 375, 330], fill=(110, 231, 183), width=3)
# peek: soldado deslocado + arma visível
soldier(d, 585, 520, 1.35, color=(37, 99, 235))
d.text((640, 250), "peek ao mirar:\narma a apontar,\ncorpo exposto", font=font(19, False), fill=(251, 191, 36))
d.line([640, 330, 600, 360], fill=(251, 191, 36), width=3)
d.text((96, 555), "cobertura baixa = agachado, levanta ao espreitar · saltar/correr/empurrar sai",
       font=font(16, False), fill=MUTED)
save(img, "composicao-cobertura-gta.png")

# 5) Zoom ADS
img, d = base("ZOOM DA MIRA (ADS)", "+/- no telemóvel e PC · roda do rato a mirar · 0,8x–1,5x · guardado")
for i, (label, r) in enumerate([("0,8x", 62), ("1,0x", 84), ("1,5x", 118)]):
    cx = 210 + i * 270
    cy = 350
    d.ellipse([cx - 135, cy - 135, cx + 135, cy + 135], fill=(15, 23, 42), outline=(51, 65, 85), width=3)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(251, 191, 36), width=3)
    d.line([cx - r - 18, cy, cx - 18, cy], fill=(74, 222, 128), width=4)
    d.line([cx + 18, cy, cx + r + 18, cy], fill=(74, 222, 128), width=4)
    d.line([cx, cy - r - 18, cx, cy - 18], fill=(74, 222, 128), width=4)
    d.line([cx, cy + 18, cx, cy + r + 18], fill=(74, 222, 128), width=4)
    d.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], fill=(74, 222, 128))
    # alvo cresce com o zoom
    s = r * 0.32
    d.ellipse([cx - s * 0.4, cy - s, cx + s * 0.4, cy - s * 0.2], fill=(226, 232, 240))
    d.rounded_rectangle([cx - s * 0.6, cy - s * 0.15, cx + s * 0.6, cy + s], 8, fill=(239, 68, 68))
    d.text((cx - 30, cy + 155), label, font=font(26), fill=WHITE)
save(img, "composicao-zoom-mira.png")
print("done")
