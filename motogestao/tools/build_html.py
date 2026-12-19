#!/usr/bin/env python3
"""Monta www/index.html (arquivo único) a partir de src/styles.css, src/body.html, src/crypto.js e src/app.js.
Inclui a biblioteca de mapas Leaflet (src/vendor, licença BSD-2) para funcionar sem depender de CDN.
O MapLibre (mapa vetorial, ~1 MB, BSD-3) é copiado para www/vendor/ e só é carregado ao abrir Viagens."""
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"

HEAD = """<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#6366f1">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>MotoGestão PRO</title>
<meta name="description" content="Controle de manutenção e gastos da sua moto">
<link rel="manifest" href="manifest.json">
<link rel="icon" type="image/png" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-192.png">
"""


def read(name: str) -> str:
    return (SRC / name).read_text(encoding="utf-8").strip("\n")


def main() -> None:
    js = read("app.js")
    marker = "/* =====================================================\n   STORAGE"
    assert marker in js, "marcador STORAGE não encontrado em app.js"
    js = js.replace(marker, read("crypto.js") + "\n\n" + read("vehicles.js") + "\n\n" + read("expert.js") + "\n\n" + read("sos.js") + "\n\n" + read("photos.js") + "\n\n" + read("repairs.js") + "\n\n" + read("legal.js") + "\n\n" + read("tomtom.js") + "\n\n" + read("autocomplete.js") + "\n\n" + read("voice.js") + "\n\n" + read("speedlimit.js") + "\n\n" + read("security.js") + "\n\n" + read("tripsafety.js") + "\n\n" + read("satellite.js") + "\n\n" + marker, 1)
    html = (
        HEAD
        + "<style>\n" + read("vendor/leaflet.css") + "\n</style>\n"
        + "<style>\n" + read("styles.css") + "\n</style>\n</head>\n<body>\n\n"
        + read("body.html")
        + "\n\n<script>\n" + read("vendor/leaflet.js") + "\n</script>"
        + "\n<script>\n" + js + "\n</script>\n</body>\n</html>\n"
    )
    vendor = ROOT / "www" / "vendor"
    vendor.mkdir(exist_ok=True)
    for f in ("maplibre-gl.js", "maplibre-gl.css", "leaflet-maplibre-gl.js"):
        shutil.copyfile(SRC / "vendor" / "maplibre" / f, vendor / f)
    out = ROOT / "www" / "index.html"
    out.write_text(html, encoding="utf-8")
    print(f"{out.relative_to(ROOT)}: {len(html.encode('utf-8')) // 1024} KB")


if __name__ == "__main__":
    main()
