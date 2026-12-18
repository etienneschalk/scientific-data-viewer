"""Build the slide decks of scripts/slides/ into artefacts/slides/.

Each folder here holding an index.html is a deck; deck.css and deck.js are
shared. The pictures are not in git: an <img src="shots/..."> comes from the
remote tour, an <img src="basemap/..."> from the basemap check. Make them first:

    env -u ELECTRON_RUN_AS_NODE node scripts/demo-video/record.mjs --skip-setup \\
        --scenario scripts/demo-video/remote-tour.mjs --out artefacts/remote-tour
    .venv/bin/python scripts/prototypes/basemap_check.py --remote

Then open artefacts/slides/<deck>/index.html. Exits 1 when a picture is missing.

Usage: python scripts/slides/build.py [--out artefacts/slides]
"""

import argparse
import re
import shutil
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SOURCE = Path(__file__).resolve().parent
PICTURES = {
    "shots": REPO / "artefacts/remote-tour/shots",
    "basemap": REPO / "artefacts/prototypes/basemap_check",
}
PICTURE = re.compile(r'src="(' + "|".join(PICTURES) + r')/([^"/]+)"')


def build_deck(deck: Path, out: Path) -> list[Path]:
    """Copy one deck and the pictures it shows; return the pictures missing."""
    shutil.copytree(deck, out, dirs_exist_ok=True)
    missing = []
    for folder, name in sorted(set(PICTURE.findall((deck / "index.html").read_text()))):
        source = PICTURES[folder] / name
        if not source.is_file():
            missing.append(source)
            continue
        (out / folder).mkdir(exist_ok=True)
        shutil.copy2(source, out / folder / name)
    return missing


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", type=Path, default=REPO / "artefacts/slides")
    out = parser.parse_args().out
    out.mkdir(parents=True, exist_ok=True)
    for shared in ("deck.css", "deck.js"):
        shutil.copy2(SOURCE / shared, out / shared)
    missing = []
    for deck in sorted(p.parent for p in SOURCE.glob("*/index.html")):
        missing += build_deck(deck, out / deck.name)
        print(f"{out / deck.name / 'index.html'}")
    for path in missing:
        print(f"missing picture: {path.relative_to(REPO)}", file=sys.stderr)
    if missing:
        print(
            "make them first: see the top of scripts/slides/build.py", file=sys.stderr
        )
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
