"""Regenerate the legacy LX Editorial files for older Linux Libertine layouts.

The current variable fonts are distributed by Fontsource. See README.md.
Manual asset preparation only. Run with Python and fonttools[woff]==4.69.1.
The originals and their SIL Open Font License live alongside the output.
"""

from pathlib import Path

from fontTools import subset


FONTS = Path(__file__).resolve().parents[1] / "public" / "assets" / "fonts"
# Preserve the basic alphabet of the original static subsets.
CORE = (
    set(range(0x20, 0x7F))
    | {0xA0, 0xB7, 0x2026, 0x2212}
    | set(range(0x2010, 0x2016))
    | set(range(0x2018, 0x2020))
)


def build(suffix, weight):
    options = subset.Options()
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    options.recalc_timestamp = False
    font = subset.load_font(FONTS / f"LinLibertine_{suffix}.woff2", options)
    worker = subset.Subsetter(options)
    worker.populate(unicodes=CORE)
    worker.subset(font)
    assert set(font.getBestCmap()) == CORE

    # Use distinct internal names for these subsets. Keep all original
    # authorship, copyright and licensing records.
    family = "LX Editorial"
    full_name = f"{family} {weight}"
    postscript = f"LXEditorial-{weight}"
    names = {1: family, 3: postscript, 4: full_name, 6: postscript}
    for record in font["name"].names:
        if record.nameID in names:
            record.string = names[record.nameID].encode(record.getEncoding())
    cff = font["CFF "].cff
    cff.fontNames[0] = postscript
    cff.topDictIndex[0].FamilyName = family
    cff.topDictIndex[0].FullName = full_name
    font.save(FONTS / f"{postscript}.woff2")


if __name__ == "__main__":
    build("R", "Regular")
    build("RB", "Bold")
