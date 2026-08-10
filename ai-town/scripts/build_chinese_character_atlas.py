"""Build the town character atlas without changing the original frame geometry."""

from pathlib import Path
import colorsys

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/assets/32x32folk.png"
TARGET = ROOT / "public/assets/chinese-town-characters.png"

# One restrained clothing colour per character. The original alpha mask and
# animation frames stay untouched so Pixi can continue slicing at 32x32.
CLOTHES = [
    (48, 79, 70),
    (87, 54, 45),
    (43, 73, 91),
    (91, 77, 59),
    (38, 83, 82),
    (120, 48, 43),
    (113, 80, 39),
    (67, 61, 72),
]
HAIR = [(35, 28, 24), (24, 23, 22), (42, 31, 25), (55, 50, 44)] * 2


def shade(base: tuple[int, int, int], luminance: float) -> tuple[int, int, int]:
    factor = 0.48 + 0.72 * luminance
    return tuple(min(255, round(channel * factor)) for channel in base)


def main() -> None:
    source = Image.open(SOURCE).convert("RGBA")
    result = source.copy()
    pixels = result.load()

    for y in range(source.height):
        character_row = 0 if y < 128 else 1
        local_y = y % 128
        frame_y = local_y % 32
        for x in range(source.width):
            r, g, b, a = pixels[x, y]
            if a == 0:
                continue

            character = character_row * 4 + x // 96
            _, saturation, value = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            skin = r > 105 and r > g >= b and 12 < r - b < 125 and saturation < 0.62
            outline = value < 0.20
            if skin or outline:
                continue

            # Hair occupies the upper half of each 32px frame. Recolour only
            # visibly chromatic pixels, leaving facial highlights intact.
            if frame_y < 17 and saturation > 0.22:
                pixels[x, y] = (*shade(HAIR[character], value), a)
            elif frame_y >= 12 and saturation > 0.18:
                pixels[x, y] = (*shade(CLOTHES[character], value), a)

    result.save(TARGET)


if __name__ == "__main__":
    main()
