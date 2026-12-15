"""Miniatura y GIF en paralelo, con límite. Ejecutar después de miniaturas_rapidas.py."""
import re
import shutil
import sys
from pathlib import Path

raiz = Path(__file__).resolve().parent
BG, HOST = "background.js", "native-host/yt_dlp_host.py"
a = {}
for n in (BG, HOST):
    if not (raiz / n).exists():
        sys.exit(f"No existe {n}. Pon este script junto a manifest.json.")
    if (raiz / (n + ".antes-paralelo")).exists():
        sys.exit("Parece que ya ejecutaste este script.")
    a[n] = (raiz / n).read_text(encoding="utf-8-sig")


def sub(n, patron, nuevo):
    a[n], cuantos = re.subn(patron, lambda m: nuevo, a[n])
    if cuantos != 1:
        sys.exit(f"No apliqué nada. No coincide en {n}: {patron}")


# Pide miniatura y GIF a la vez
sub(BG, r'getPreview\(details\.url, tab\?\.url, "image"\)\s*\.then\(\(\) => getPreview\(details\.url, tab\?\.url, "gif"\)\)\s*\.catch\(\(\) => \{\}\);',
    'getPreview(details.url, tab?.url, "image").catch(() => {});\n'
    '        getPreview(details.url, tab?.url, "gif").catch(() => {});')

# Límite: 3 miniaturas y 2 GIF a la vez
sub(BG, r"await chrome\.runtime\.sendNativeMessage\(downloadHost, \{",
    "await enviarPreview({")
a[BG] += '''
const limites = { image: 3, gif: 2 };
const activos = { image: 0, gif: 0 };
const esperando = { image: [], gif: [] };

async function enviarPreview(mensaje) {
  const tipo = mensaje.want;
  if (activos[tipo] >= limites[tipo]) await new Promise((r) => esperando[tipo].push(r));
  activos[tipo] += 1;
  try {
    return await chrome.runtime.sendNativeMessage(downloadHost, mensaje);
  } finally {
    activos[tipo] -= 1;
    esperando[tipo].shift()?.();
  }
}
'''

# GIF un poco más ligero
sub(HOST, r'\["-t", "2", "-an", "-vf", "fps=5,scale=160:-2", "-f", "gif"\]',
    '["-t", "1.5", "-an", "-vf", "fps=5,scale=140:-2:flags=fast_bilinear", "-f", "gif"]')

for n, texto in a.items():
    shutil.copy2(raiz / n, raiz / (n + ".antes-paralelo"))
    (raiz / n).write_text(texto, encoding="utf-8")
    print("Actualizado:", n)
print("Ahora vuelve a ejecutar install-host.ps1 y recarga la extensión.")