"""Generate crisp warm-amber LifeRPG Android launcher icons using Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
PUB_ASSETS = ROOT / "public" / "assets"
RES_DIR = ROOT / "android" / "app" / "src" / "main" / "res"

PUB_ASSETS.mkdir(parents=True, exist_ok=True)


def draw_icon(size: int = 512, transparent_bg: bool = False) -> Image.Image:
    # Draw at 2x for clean supersampled anti-aliasing
    s = size * 2
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    if not transparent_bg:
        # Warm amber-terracotta gradient background
        for y in range(s):
            t = y / max(s - 1, 1)
            r = int(208 * (1 - t) + 132 * t)
            g = int(129 * (1 - t) + 66 * t)
            b = int(46 * (1 - t) + 26 * t)
            draw.line([(0, y), (s, y)], fill=(r, g, b, 255))

    cx, cy = s // 2, s // 2

    # Subtle outer warm halo
    halo_r = int(s * 0.36)
    draw.ellipse(
        [cx - halo_r, cy - halo_r, cx + halo_r, cy + halo_r],
        fill=(255, 240, 204, 48),
    )

    # Leather pocket journal body
    jw, jh = int(s * 0.44), int(s * 0.52)
    jx0, jy0 = cx - jw // 2, cy - jh // 2 + int(s * 0.02)
    jx1, jy1 = jx0 + jw, jy0 + jh
    rad = int(s * 0.065)

    # Soft drop shadow
    draw.rounded_rectangle(
        [jx0 + int(s * 0.015), jy0 + int(s * 0.025), jx1 + int(s * 0.015), jy1 + int(s * 0.025)],
        radius=rad,
        fill=(55, 28, 10, 90),
    )
    # Pages peeking right
    draw.rounded_rectangle(
        [jx0 + int(s * 0.03), jy0 + int(s * 0.025), jx1 + int(s * 0.025), jy1 - int(s * 0.01)],
        radius=rad,
        fill=(255, 247, 230, 255),
        outline=(112, 62, 24, 255),
        width=max(2, s // 110),
    )
    # Cover
    draw.rounded_rectangle(
        [jx0, jy0, jx1, jy1],
        radius=rad,
        fill=(248, 224, 178, 255),
        outline=(102, 54, 18, 255),
        width=max(3, s // 95),
    )
    # Spine band
    spine_w = int(jw * 0.16)
    draw.rounded_rectangle(
        [jx0, jy0, jx0 + spine_w, jy1],
        radius=rad // 2,
        fill=(152, 78, 26, 255),
    )
    # Ribbon bookmark
    rx0 = cx + int(jw * 0.16)
    rx1 = rx0 + int(s * 0.048)
    draw.polygon(
        [
            (rx0, jy1 - int(s * 0.04)),
            (rx1, jy1 - int(s * 0.04)),
            (rx1, jy1 + int(s * 0.085)),
            ((rx0 + rx1) // 2, jy1 + int(s * 0.048)),
            (rx0, jy1 + int(s * 0.085)),
        ],
        fill=(220, 76, 76, 255),
    )

    # Four-point golden star emblem on journal cover
    scx = cx + spine_w // 4
    scy = cy - int(s * 0.01)
    outer = int(s * 0.135)
    inner = int(s * 0.048)
    star_pts = [
        (scx, scy - outer),
        (scx + inner, scy - inner),
        (scx + outer, scy),
        (scx + inner, scy + inner),
        (scx, scy + outer),
        (scx - inner, scy + inner),
        (scx - outer, scy),
        (scx - inner, scy - inner),
    ]
    draw.polygon(star_pts, fill=(208, 122, 34, 255))
    inner2 = int(s * 0.075)
    inner2s = int(s * 0.026)
    draw.polygon(
        [
            (scx, scy - inner2),
            (scx + inner2s, scy - inner2s),
            (scx + inner2, scy),
            (scx + inner2s, scy + inner2s),
            (scx, scy + inner2),
            (scx - inner2s, scy + inner2s),
            (scx - inner2, scy),
            (scx - inner2s, scy - inner2s),
        ],
        fill=(255, 248, 224, 255),
    )

    # Tiny green sprout peeking at top of journal
    st_x, st_y = scx, jy0 + int(s * 0.005)
    draw.line([(st_x, st_y), (st_x, st_y - int(s * 0.075))], fill=(47, 133, 90, 255), width=max(4, s // 55))
    leaf_w, leaf_h = int(s * 0.068), int(s * 0.036)
    draw.ellipse([st_x - leaf_w * 1.15, st_y - int(s * 0.105), st_x - int(s * 0.002), st_y - int(s * 0.105) + leaf_h], fill=(72, 187, 120, 255))
    draw.ellipse([st_x + int(s * 0.002), st_y - int(s * 0.11), st_x + leaf_w * 1.15, st_y - int(s * 0.11) + leaf_h], fill=(56, 161, 105, 255))

    return img.resize((size, size), Image.Resampling.LANCZOS)


def make_round(img: Image.Image) -> Image.Image:
    size = img.size[0]
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, size - 1, size - 1], fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def main():
    master = draw_icon(512, transparent_bg=False)
    master.save(PUB_ASSETS / "app-icon.png")
    print("Saved public/assets/app-icon.png")

    fg_master = draw_icon(432, transparent_bg=True)

    densities = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    if RES_DIR.exists():
        for folder, px in densities.items():
            target = RES_DIR / folder
            target.mkdir(parents=True, exist_ok=True)
            sq = master.resize((px, px), Image.Resampling.LANCZOS)
            sq.save(target / "ic_launcher.png")
            make_round(sq).save(target / "ic_launcher_round.png")
            fg = fg_master.resize((int(px * 2.25), int(px * 2.25)), Image.Resampling.LANCZOS)
            fg.save(target / "ic_launcher_foreground.png")
            print(f"Updated {folder}")


if __name__ == "__main__":
    main()
