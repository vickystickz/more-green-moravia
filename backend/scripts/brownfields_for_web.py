"""Make the map's brownfield layer from olomouc_brown_fields.geojson.

The source is in the Czech S-JTSK grid (EPSG:5514) but doesn't say so in the
file. This writes a WGS84 copy for the website with every site's outline
unchanged (rounded to ~10 cm), plus its name, ownership and
area in hectares.

    uv run python scripts/brownfields_for_web.py
    uv run python scripts/brownfields_for_web.py SOURCE OUTPUT

Rerun it after every new brownfields export.
"""

import json
import sys
from pathlib import Path

from pyproj import Transformer

from app.ingest import _crs, _drop_z, _reproject

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "frontend/data/olomouc_brown_fields.geojson"
OUTPUT = ROOT / "frontend/data/olomouc_brown_fields_wgs84.geojson"


def _hectares(value) -> float | None:
    """"1,5" (Czech decimal comma) -> 1.5; None when missing."""
    try:
        return float(str(value).replace(",", "."))
    except ValueError:
        return None


def main(source: Path = SOURCE, output: Path = OUTPUT) -> None:
    crs = _crs(source) or "EPSG:5514"
    transform = Transformer.from_crs(crs, "EPSG:4326", always_xy=True).transform
    features = json.loads(source.read_text(encoding="utf-8"))["features"]
    out = []
    for feature in features:
        p = feature.get("properties") or {}
        geometry = _reproject(_drop_z(feature.get("geometry")), transform)
        if not geometry:
            continue
        props = {
            "name": p.get("Nazev"),
            "ownership": p.get("Vlastnictv"),
            "area_ha": _hectares(p.get("Rozloha__h")),
        }
        out.append({"type": "Feature", "properties": props, "geometry": geometry})
    output.write_text(
        json.dumps(
            {"type": "FeatureCollection", "features": out},
            ensure_ascii=False,
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )
    print(f"{output}: {len(out)} brownfields (from {crs})")


if __name__ == "__main__":
    main(*(Path(a) for a in sys.argv[1:3]))
