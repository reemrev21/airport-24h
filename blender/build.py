"""
Builds every model and writes public/models/*.glb.

    npm run models
    # = blender --background --factory-startup --python blender/build.py

Optional: `-- --preview DIR` also renders a PNG of each model into DIR.

The exported files are then compressed by scripts/compress-models.mjs
(meshopt + quantization), which needs Node and `npm install`.
"""
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import aircraft  # noqa: E402
import buildings  # noqa: E402
import lib  # noqa: E402
import vehicles  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "models")

MODELS = {
    "a320": lambda: aircraft.build("A320"),
    "b737": lambda: aircraft.build("B737"),
    "b777": lambda: aircraft.build("B777"),
    "b787": lambda: aircraft.build("B787"),
    "a380": lambda: aircraft.build("A380"),
    "terminal": buildings.terminal,
    "tower": buildings.tower,
    "jetbridge": buildings.jet_bridge,
    "jetbridge_upper": buildings.jet_bridge_upper,
    "vehicles": vehicles.all_vehicles,
}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    preview = argv[argv.index("--preview") + 1] if "--preview" in argv else None
    only = [a for a in argv if not a.startswith("--") and a != preview]
    os.makedirs(OUT, exist_ok=True)
    written = []
    for name, make in MODELS.items():
        if only and name not in only:
            continue
        lib.reset()
        make()
        path = os.path.normpath(os.path.join(OUT, f"{name}.glb"))
        lib.export(path)
        print(f"wrote {path} ({os.path.getsize(path) // 1024} KB)")
        written.append(path)
        if preview:
            import render
            render.preview(os.path.join(preview, f"{name}.png"))
    if written:
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts", "compress-models.mjs")
        subprocess.run(["node", os.path.normpath(script), *written], check=True)


main()
