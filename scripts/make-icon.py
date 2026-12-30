"""Build the app icon set: white tile, green circle, five white sound bars."""
from PIL import Image, ImageDraw

GREEN = (15, 138, 94, 255)
WHITE = (255, 255, 255, 255)
TRANSPARENT = (0, 0, 0, 0)

# Bar geometry in 1024 space: (center x, top y, bottom y)
BARS = [
    (353, 458, 567),
    (430, 403, 618),
    (512, 322, 700),
    (592, 382, 640),
    (668, 440, 585),
]
BAR_WIDTH = 44
CIRCLE_RADIUS = 317.5
CENTER = 512


def draw_bars(draw: ImageDraw.ImageDraw, scale: float, offset: float, color) -> None:
    cx = offset + CENTER * scale
    for x, top, bottom in BARS:
        x0 = offset + (x - BAR_WIDTH / 2) * scale
        x1 = offset + (x + BAR_WIDTH / 2) * scale
        y0 = offset + top * scale
        y1 = offset + bottom * scale
        radius = (x1 - x0) / 2
        draw.rounded_rectangle([x0, y0, x1, y1], radius=radius, fill=color)


def render(size: int, *, background, circle, bars, circle_radius: float, scale: float = 1.0):
    """Draw the logo at 4x and downscale for smooth edges."""
    ss = 4
    big = size * ss
    unit = big / 1024.0
    img = Image.new("RGBA", (big, big), background)
    draw = ImageDraw.Draw(img)
    cx = cy = big / 2
    r = circle_radius * unit * scale
    if circle is not None:
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=circle)
    if bars is not None:
        # Bars are drawn relative to the 1024 canvas, then scaled about the center.
        s = unit * scale
        off = big / 2 - CENTER * s
        draw_bars(draw, s, off, bars)
    return img.resize((size, size), Image.LANCZOS)


def save(img: Image.Image, path: str, mode: str) -> None:
    img.convert(mode).save(path, "PNG", optimize=True)
    print("wrote", path, img.size, mode)


if __name__ == "__main__":
    base = "mobile/assets"

    # App icon: white background, green circle, white bars.
    save(render(1024, background=WHITE, circle=GREEN, bars=WHITE, circle_radius=CIRCLE_RADIUS), f"{base}/icon.png", "RGB")

    # Adaptive icon foreground: same art, transparent outside, kept inside the safe zone
    # (circle radius 272 like the previous foreground so nothing gets cropped).
    fg_scale = 272 / CIRCLE_RADIUS
    save(
        render(1024, background=TRANSPARENT, circle=GREEN, bars=WHITE, circle_radius=CIRCLE_RADIUS, scale=fg_scale),
        f"{base}/android-icon-foreground.png",
        "RGBA",
    )

    # Adaptive icon background: solid white.
    save(Image.new("RGBA", (1024, 1024), WHITE), f"{base}/android-icon-background.png", "RGBA")

    # Monochrome icon: white circle with the bars cut out.
    save(
        render(1024, background=TRANSPARENT, circle=WHITE, bars=TRANSPARENT, circle_radius=CIRCLE_RADIUS, scale=fg_scale),
        f"{base}/android-icon-monochrome.png",
        "RGBA",
    )

    # Splash icon: circle diameter ~330 of 512, transparent around it.
    splash_scale = 165 / CIRCLE_RADIUS
    save(
        render(512, background=TRANSPARENT, circle=GREEN, bars=WHITE, circle_radius=CIRCLE_RADIUS, scale=splash_scale),
        f"{base}/splash-icon.png",
        "RGBA",
    )

    # Favicon, 64x64 fully filled.
    save(
        render(64, background=GREEN, circle=GREEN, bars=WHITE, circle_radius=CIRCLE_RADIUS, scale=1.35),
        f"{base}/favicon.png",
        "RGB",
    )
