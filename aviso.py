"""Notificación y ✓ al terminar una descarga. Ejecutar junto a manifest.json."""
import re
import shutil
import struct
import sys
import zlib
from pathlib import Path

raiz = Path(__file__).resolve().parent
bg = raiz / "background.js"
if not bg.exists():
    sys.exit("No encontré background.js. Pon este script junto a manifest.json.")

texto = bg.read_text(encoding="utf-8-sig")
nuevo, a = re.subn(r'(progress\.state === "complete"\s*\?\s*)""', r'\1"✓"', texto)
b = nuevo.count('chrome.runtime.getURL("notification.svg")')
nuevo = nuevo.replace('chrome.runtime.getURL("notification.svg")',
                      'chrome.runtime.getURL("notification.png")')
if a != 1 or b != 1:
    sys.exit("No apliqué nada: background.js no coincide con lo esperado.")


def pixel(x, y):
    """Fondo verde con una palomita oscura."""
    def cerca(x1, y1, x2, y2):
        dx, dy = x2 - x1, y2 - y1
        t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)))
        return (x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2 <= 81
    marca = cerca(32, 66, 54, 88) or cerca(54, 88, 98, 42)
    return bytes((17, 17, 27) if marca else (166, 227, 161))


def bloque(tipo, datos):
    return (struct.pack(">I", len(datos)) + tipo + datos
            + struct.pack(">I", zlib.crc32(tipo + datos)))


filas = b"".join(b"\0" + b"".join(pixel(x, y) for x in range(128)) for y in range(128))
png = (b"\x89PNG\r\n\x1a\n"
       + bloque(b"IHDR", struct.pack(">IIBBBBB", 128, 128, 8, 2, 0, 0, 0))
       + bloque(b"IDAT", zlib.compress(filas)) + bloque(b"IEND", b""))

shutil.copy2(bg, raiz / "background.js.antes-aviso")
(raiz / "notification.png").write_bytes(png)
bg.write_text(nuevo, encoding="utf-8")
print("Listo. Recarga la extensión.")