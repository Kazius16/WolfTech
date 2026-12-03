"""
PREPARAR UNA FOTO (skill /fotos, paso 3)
Deja la foto oficial de la marca lista para la tienda:
  · quita el fondo blanco o gris claro que toca los bordes (lo vuelve transparente),
    sin tocar las partes blancas del producto que no tocan el borde,
  · recorta el espacio vacío,
  · la centra en un cuadrado con un margen pequeño,
  · la guarda en WebP de 900 × 900 con transparencia.
La tienda la muestra sobre su fondo oscuro (.frame en app/globals.css).

Uso: python -I scripts/fotos/preparar.py <entrada> <salida.webp> [--con-fondo]
  --con-fondo  no quita el fondo (para fotos con fondo de color o ambiente)
Necesita Pillow (python -m pip install pillow).
"""
import sys
from PIL import Image, ImageDraw, ImageChops, ImageFilter

LADO = 900          # tamaño final, igual que reducirImagen() del admin
MARGEN = 0.04       # aire alrededor del producto
TOLERANCIA = 26     # qué tan parecido a blanco tiene que ser el fondo (0-255)


def quitar_fondo(img):
    """Vuelve transparente el fondo claro conectado con los bordes."""
    rgba = img.convert('RGBA')
    w, h = rgba.size
    # máscara: 255 = píxel claro (posible fondo), 0 = producto
    gris = rgba.convert('L')
    alfa = rgba.getchannel('A')
    # algunas marcas (MSI) publican fotos con fondo negro: si las esquinas son
    # oscuras y opacas, el fondo a quitar es el negro y no el blanco
    esquinas = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    oscuro = all(gris.getpixel(e) < 30 and alfa.getpixel(e) > 200 for e in esquinas)
    if oscuro:
        claro = gris.point(lambda v: 255 if v <= 12 else 0)
    else:
        claro = gris.point(lambda v: 255 if v >= 255 - TOLERANCIA else 0)
    # lo que ya era transparente también cuenta como fondo
    claro = ImageChops.lighter(claro, alfa.point(lambda a: 255 if a < 20 else 0))
    # rellena desde cada borde: solo el fondo conectado al borde queda marcado (128)
    semillas = [(x, 0) for x in range(0, w, 8)] + [(x, h - 1) for x in range(0, w, 8)] \
        + [(0, y) for y in range(0, h, 8)] + [(w - 1, y) for y in range(0, h, 8)]
    for s in semillas:
        if claro.getpixel(s) == 255:
            ImageDraw.floodfill(claro, s, 128)
    fondo = claro.point(lambda v: 255 if v == 128 else 0)
    if fondo.getbbox() is None:
        return rgba
    # borde suave para que no quede un serrucho blanco alrededor
    fondo = fondo.filter(ImageFilter.GaussianBlur(0.8))
    nueva = ImageChops.subtract(alfa, fondo)
    rgba.putalpha(nueva)
    return rgba


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) != 2:
        print(__doc__)
        sys.exit(1)
    entrada, salida = args
    img = Image.open(entrada)
    img.load()
    img = img.convert('RGBA') if '--con-fondo' in sys.argv else quitar_fondo(img)
    caja = img.getchannel('A').point(lambda a: 255 if a > 12 else 0).getbbox()
    if caja:
        img = img.crop(caja)
    w, h = img.size
    lado = int(max(w, h) * (1 + 2 * MARGEN))
    lienzo = Image.new('RGBA', (lado, lado), (0, 0, 0, 0))
    lienzo.paste(img, ((lado - w) // 2, (lado - h) // 2), img)
    lienzo = lienzo.resize((LADO, LADO), Image.LANCZOS)
    lienzo.save(salida, 'WEBP', quality=86, method=6)
    transparente = sum(lienzo.getchannel('A').histogram()[:20]) / (LADO * LADO)
    print(f'{salida}: {LADO}×{LADO}, original {w}×{h} recortado, {transparente:.0%} transparente')


if __name__ == '__main__':
    main()
