"""Finalize and validate the 12x8 Chinese character candidate atlas."""

from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/assets/candidates/chinese-town-characters-v2-source.png"
TARGET = ROOT / "public/assets/candidates/chinese-town-characters-v2.png"


X_CENTRES = (27, 52, 77, 123, 147, 171, 216, 240, 264, 306, 330, 354)
SOURCE_ROWS = ((0, 36), (35, 65), (64, 95), (94, 126), (133, 167), (166, 198), (198, 231))


def main() -> None:
    source = Image.open(SOURCE).convert("RGBA")
    if source.size != (1536, 1024):
        raise ValueError(f"Expected a 1536x1024 source, got {source.size}")

    reduced = source.resize((384, 256), Image.Resampling.NEAREST)
    pixels = reduced.load()
    for y in range(reduced.height):
        for x in range(reduced.width):
            r, g, b, a = pixels[x, y]
            # This is deliberately a hard pixel-art key, not a photographic
            # soft matte: preserve warm skin and red clothing while removing
            # only the high-saturation magenta backdrop.
            if r > 45 and b > 45 and min(r, b) - g > 32 and b - g > 25:
                pixels[x, y] = (0, 0, 0, 0)
            else:
                pixels[x, y] = (r, g, b, 255)

    atlas = Image.new("RGBA", (384, 256), (0, 0, 0, 0))
    # The generated reference contains four complete direction rows for the
    # first four characters and three for the last four. Mirror the lower side
    # row to obtain the missing opposite direction without inventing a pose.
    output_sources = ((0, False), (1, False), (2, False), (3, False), (4, False), (5, False), (5, True), (6, False))
    for row, (source_row, mirror) in enumerate(output_sources):
        top, bottom = SOURCE_ROWS[source_row]
        for column, centre_x in enumerate(X_CENTRES):
            sprite = reduced.crop((centre_x - 12, top, centre_x + 12, bottom))
            bbox = sprite.getchannel("A").getbbox()
            if bbox is None:
                raise ValueError(f"Empty source frame at column {column + 1}, source row {source_row + 1}")
            sprite = sprite.crop(bbox)
            if mirror:
                sprite = sprite.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            if sprite.width > 28 or sprite.height > 30:
                scale = min(28 / sprite.width, 30 / sprite.height)
                sprite = sprite.resize(
                    (max(1, round(sprite.width * scale)), max(1, round(sprite.height * scale))),
                    Image.Resampling.NEAREST,
                )
            x = column * 32 + (32 - sprite.width) // 2
            y = row * 32 + 31 - sprite.height
            atlas.alpha_composite(sprite, (x, y))

    for row in range(8):
        for column in range(12):
            cell = atlas.crop((column * 32, row * 32, (column + 1) * 32, (row + 1) * 32))
            bbox = cell.getchannel("A").getbbox()
            if bbox is None:
                raise ValueError(f"Empty frame at column {column + 1}, row {row + 1}")
            left, top, right, bottom = bbox
            if left == 0 or top == 0 or right == 32 or bottom == 32:
                raise ValueError(
                    f"Frame touches its boundary at column {column + 1}, row {row + 1}: {bbox}"
                )

    atlas.save(TARGET)
    print(f"Validated 84 source frames, mirrored 12 side frames, and wrote {TARGET}")


if __name__ == "__main__":
    main()
