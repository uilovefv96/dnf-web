# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=10,<14", "numpy>=1.26"]
# ///
"""
Deterministic game asset processor:
- Resizes 16:9 scenic backgrounds to crisp 1280x720 PNGs
- Removes pure chroma green (#00FF00) or magenta (#FF00FF) backgrounds via
  border flood-fill + color-spill desaturation + alpha edge cleanup (zero fake transparency!)
- Auto-crops characters cleanly with bottom-center foot anchor padding
- Slices the 3x2 RPG skill/potion icon grid into 6 crisp 96x96 square PNGs
- Verifies alpha channels on every transparent sprite
"""

import os
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path("/Users/kevin/Downloads/日常/dnf-web")
RAW = Path("/Users/kevin/Library/Application Support/orca/agy-sessions/076fd73f3265e7334620a87c04ac1fe5/brain/b23bb38f-742d-40ef-b149-d00a7d9d8583")
OUT = ROOT / "public" / "assets"


def ensure_dirs() -> None:
    for sub in ["bg", "sprites", "portraits", "icons"]:
        (OUT / sub).mkdir(parents=True, exist_ok=True)


def process_bg(src_name: str, dst_name: str, width: int = 1280, height: int = 720) -> None:
    src = RAW / src_name
    if not src.exists():
        print(f"[SKIP] missing bg {src}")
        return
    im = Image.open(src).convert("RGB")
    # Center-crop to 16:9 if aspect differs
    tw, th = width, height
    sw, sh = im.size
    target_ratio = tw / th
    src_ratio = sw / sh
    if abs(src_ratio - target_ratio) > 0.02:
        if src_ratio > target_ratio:
            nw = int(sh * target_ratio)
            left = (sw - nw) // 2
            im = im.crop((left, 0, left + nw, sh))
        else:
            nh = int(sw / target_ratio)
            top = (sh - nh) // 2
            im = im.crop((0, top, sw, top + nh))
    im = im.resize((tw, th), Image.Resampling.LANCZOS)
    dst = OUT / "bg" / dst_name
    im.save(dst, "PNG", optimize=True)
    print(f"[BG] {dst} ({im.size[0]}x{im.size[1]})")


def process_portrait(src_name: str, dst_name: str, size: int = 192) -> None:
    src = RAW / src_name
    if not src.exists():
        print(f"[SKIP] missing portrait {src}")
        return
    im = Image.open(src).convert("RGBA")
    sw, sh = im.size
    side = min(sw, sh)
    left = (sw - side) // 2
    top = (sh - side) // 2
    im = im.crop((left, top, left + side, top + side)).resize((size, size), Image.Resampling.LANCZOS)
    dst = OUT / "portraits" / dst_name
    im.save(dst, "PNG", optimize=True)
    print(f"[PORTRAIT] {dst} ({size}x{size})")


def chroma_key_image(im: Image.Image, key_mode: str = "green") -> Image.Image:
    im = im.convert("RGBA")
    arr = np.array(im, dtype=np.int16)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    corners = [arr[2, 2, :3], arr[2, w - 3, :3], arr[h - 3, 2, :3], arr[h - 3, w - 3, :3]]
    bg_rgb = np.median(np.array(corners), axis=0)

    if key_mode == "green":
        dist_bg = np.sqrt((r - bg_rgb[0]) ** 2 + (g - bg_rgb[1]) ** 2 + (b - bg_rgb[2]) ** 2)
        is_key = ((g - np.maximum(r, b)) > 36) & (g > 90) | (dist_bg < 68)
    else:
        dist_bg = np.sqrt((r - bg_rgb[0]) ** 2 + (g - bg_rgb[1]) ** 2 + (b - bg_rgb[2]) ** 2)
        is_key = ((np.minimum(r, b) - g) > 36) & (r > 100) & (b > 100) | (dist_bg < 68)

    bg_mask = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        if is_key[0, x]:
            bg_mask[0, x] = True
            q.append((0, x))
        if is_key[h - 1, x]:
            bg_mask[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_key[y, 0] and not bg_mask[y, 0]:
            bg_mask[y, 0] = True
            q.append((y, 0))
        if is_key[y, w - 1] and not bg_mask[y, w - 1]:
            bg_mask[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg_mask[ny, nx] and is_key[ny, nx]:
                bg_mask[ny, nx] = True
                q.append((ny, nx))

    if key_mode == "green":
        pure_hole = ((g - np.maximum(r, b)) > 75) & (g > 155)
    else:
        pure_hole = ((np.minimum(r, b) - g) > 75) & (r > 155) & (b > 155)
    bg_mask |= pure_hole

    out = arr.copy()
    out[bg_mask, 3] = 0

    padded = np.pad(bg_mask, 1, mode="constant", constant_values=True)
    near_bg = (
        padded[:-2, 1:-1]
        | padded[2:, 1:-1]
        | padded[1:-1, :-2]
        | padded[1:-1, 2:]
    ) & (~bg_mask)

    if key_mode == "green":
        spill = near_bg & (out[:, :, 1] > np.maximum(out[:, :, 0], out[:, :, 2]))
        out[spill, 1] = np.maximum(out[spill, 0], out[spill, 2])
        very_green = near_bg & ((arr[:, :, 1] - np.maximum(arr[:, :, 0], arr[:, :, 2])) > 20)
        out[very_green, 3] = 140
    else:
        spill = near_bg & (np.minimum(out[:, :, 0], out[:, :, 2]) > out[:, :, 1])
        avg = (out[spill, 1] + np.minimum(out[spill, 0], out[spill, 2])) // 2
        out[spill, 0] = np.minimum(out[spill, 0], avg + 20)
        out[spill, 2] = np.minimum(out[spill, 2], avg + 20)
        very_mag = near_bg & ((np.minimum(arr[:, :, 0], arr[:, :, 2]) - arr[:, :, 1]) > 20)
        out[very_mag, 3] = 140

    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")


def slice_2x2_sheet(
    src_name: str,
    out_names: list[str],
    key_mode: str = "green",
    target_h: int = 188,
) -> None:
    src = RAW / src_name
    if not src.exists():
        print(f"[SKIP] missing 2x2 sheet {src}")
        return

    sheet = Image.open(src).convert("RGBA")
    full_keyed = chroma_key_image(sheet, key_mode)
    full_alpha = np.array(full_keyed)[:, :, 3] > 64
    sh, sw = full_alpha.shape

    # Automatically find the cleanest empty vertical/horizontal gap near the center (42%..60%)
    # so long swords crossing the exact 50% line are NEVER sliced off into the neighboring quadrant!
    x_lo, x_hi = int(sw * 0.42), int(sw * 0.60)
    col_counts = full_alpha[:, x_lo:x_hi].sum(axis=0)
    split_x = x_lo + int(np.argmin(col_counts))

    y_lo, y_hi = int(sh * 0.42), int(sh * 0.60)
    row_counts = full_alpha[y_lo:y_hi, :].sum(axis=1)
    split_y = y_lo + int(np.argmin(row_counts))

    quads = [
        (0, 0, split_x, split_y),
        (split_x, 0, sw, split_y),
        (0, split_y, split_x, sh),
        (split_x, split_y, sw, sh),
    ]

    extracted: list[Image.Image] = []
    for box in quads:
        cell = full_keyed.crop(box)
        bbox = cell.getbbox()
        if bbox:
            cell = cell.crop(bbox)
        extracted.append(cell)

    max_raw_h = max(im.size[1] for im in extracted)
    scale = target_h / max(1, max_raw_h)

    scaled: list[tuple[Image.Image, float]] = []
    for im in extracted:
        nw = max(16, int(round(im.size[0] * scale)))
        nh = max(16, int(round(im.size[1] * scale)))
        rs = im.resize((nw, nh), Image.Resampling.LANCZOS)
        # Anchor X on central torso band (rows 25%..65%) so raised swords/billowing capes never jerk the body horizontally!
        alpha = np.array(rs)[:, :, 3]
        band = alpha[int(nh * 0.22) : max(1, int(nh * 0.65)), :]
        xs = np.where(band > 128)[1]
        torso_cx = float(xs.mean()) if len(xs) > 0 else nw / 2.0
        scaled.append((rs, torso_cx))

    max_left = max(int(round(cx)) for _, cx in scaled)
    max_right = max(int(round(im.size[0] - cx)) for im, cx in scaled)
    pad = 8
    frame_w = max_left + max_right + pad * 2
    frame_h = target_h + pad * 2
    anchor_x = max_left + pad

    for out_name, (rs, cx) in zip(out_names, scaled):
        canvas = Image.new("RGBA", (frame_w, frame_h), (0, 0, 0, 0))
        paste_x = int(round(anchor_x - cx))
        paste_y = frame_h - pad - rs.size[1]
        canvas.paste(rs, (paste_x, paste_y), rs)
        dst = OUT / "sprites" / out_name
        canvas.save(dst, "PNG", optimize=True)
        tpct = float((np.array(canvas)[:, :, 3] == 0).mean() * 100.0)
        print(f"[SHEET] {dst} ({frame_w}x{frame_h}, torso_cx={cx:.1f}, transparent={tpct:.1f}%)")


def slice_hero_walk_sheet(src_name: str, target_h: int = 188) -> None:
    slice_2x2_sheet(
        src_name,
        ["hero_walk_0.png", "hero_walk_1.png", "hero_walk_2.png", "hero_walk_3.png"],
        "green",
        target_h,
    )


def chroma_key_extract(
    src_name: str,
    dst_name: str,
    key_mode: str = "green",
    target_h: int = 240,
) -> None:
    src = RAW / src_name
    if not src.exists():
        print(f"[SKIP] missing sprite {src}")
        return

    im = Image.open(src).convert("RGBA")
    arr = np.array(im, dtype=np.int16)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # Sample actual corner color to adapt to slight model hue shifts
    corners = [arr[2, 2, :3], arr[2, w - 3, :3], arr[h - 3, 2, :3], arr[h - 3, w - 3, :3]]
    bg_rgb = np.median(np.array(corners), axis=0)

    if key_mode == "green":
        # Strong green dominance OR close to sampled corner green
        dist_bg = np.sqrt((r - bg_rgb[0]) ** 2 + (g - bg_rgb[1]) ** 2 + (b - bg_rgb[2]) ** 2)
        is_key = ((g - np.maximum(r, b)) > 36) & (g > 90) | (dist_bg < 68)
    else:
        # Magenta key (#FF00FF): high R and B, low G
        dist_bg = np.sqrt((r - bg_rgb[0]) ** 2 + (g - bg_rgb[1]) ** 2 + (b - bg_rgb[2]) ** 2)
        is_key = ((np.minimum(r, b) - g) > 36) & (r > 100) & (b > 100) | (dist_bg < 68)

    # Border flood-fill so internal green/magenta gems inside character armor survive!
    bg_mask = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        if is_key[0, x]:
            bg_mask[0, x] = True
            q.append((0, x))
        if is_key[h - 1, x]:
            bg_mask[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_key[y, 0] and not bg_mask[y, 0]:
            bg_mask[y, 0] = True
            q.append((y, 0))
        if is_key[y, w - 1] and not bg_mask[y, w - 1]:
            bg_mask[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg_mask[ny, nx] and is_key[ny, nx]:
                bg_mask[ny, nx] = True
                q.append((ny, nx))

    # Also catch small enclosed holes between legs/arm and torso if strongly pure key color
    if key_mode == "green":
        pure_hole = ((g - np.maximum(r, b)) > 75) & (g > 155)
    else:
        pure_hole = ((np.minimum(r, b) - g) > 75) & (r > 155) & (b > 155)
    bg_mask |= pure_hole

    out = arr.copy()
    out[bg_mask, 3] = 0

    # 1-pixel edge defringe & spill suppression on boundary pixels touching transparency
    padded = np.pad(bg_mask, 1, mode="constant", constant_values=True)
    near_bg = (
        padded[:-2, 1:-1]
        | padded[2:, 1:-1]
        | padded[1:-1, :-2]
        | padded[1:-1, 2:]
    ) & (~bg_mask)

    if key_mode == "green":
        spill = near_bg & (out[:, :, 1] > np.maximum(out[:, :, 0], out[:, :, 2]))
        out[spill, 1] = np.maximum(out[spill, 0], out[spill, 2])
        # Soft feather on extreme green edge pixels
        very_green = near_bg & ((arr[:, :, 1] - np.maximum(arr[:, :, 0], arr[:, :, 2])) > 20)
        out[very_green, 3] = 140
    else:
        spill = near_bg & (np.minimum(out[:, :, 0], out[:, :, 2]) > out[:, :, 1])
        avg = (out[spill, 1] + np.minimum(out[spill, 0], out[spill, 2])) // 2
        out[spill, 0] = np.minimum(out[spill, 0], avg + 20)
        out[spill, 2] = np.minimum(out[spill, 2], avg + 20)
        very_mag = near_bg & ((np.minimum(arr[:, :, 0], arr[:, :, 2]) - arr[:, :, 1]) > 20)
        out[very_mag, 3] = 140

    result = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")

    # Auto-crop to non-transparent bounding box with clean padding
    bbox = result.getbbox()
    if bbox:
        result = result.crop(bbox)

    # Scale smoothly to target height preserving aspect ratio
    cw, ch = result.size
    scale = target_h / max(1, ch)
    nw = max(16, int(round(cw * scale)))
    nh = target_h
    result = result.resize((nw, nh), Image.Resampling.LANCZOS)

    # Place onto clean padded canvas with exact bottom-center foot anchor
    pad = 8
    final_im = Image.new("RGBA", (nw + pad * 2, nh + pad * 2), (0, 0, 0, 0))
    final_im.paste(result, (pad, pad), result)

    # Verify real transparency
    alpha_arr = np.array(final_im)[:, :, 3]
    transparent_pct = float((alpha_arr == 0).mean() * 100.0)
    dst = OUT / "sprites" / dst_name
    final_im.save(dst, "PNG", optimize=True)
    print(f"[SPRITE] {dst} ({final_im.size[0]}x{final_im.size[1]}, transparent={transparent_pct:.1f}%)")


def slice_skill_icons() -> None:
    src = RAW / "skill_icons_sheet_1798016957957.jpg"
    if not src.exists():
        print(f"[SKIP] missing icons {src}")
        return
    im = Image.open(src).convert("RGBA")
    w, h = im.size
    cell_w = w / 3.0
    cell_h = h / 2.0
    names = [
        "icon_skill_1.png",
        "icon_skill_2.png",
        "icon_skill_3.png",
        "icon_skill_4.png",
        "icon_hp_potion.png",
        "icon_mp_potion.png",
    ]
    # Trim 7% border around each cell so thick black dividers never leak in
    for idx, name in enumerate(names):
        col = idx % 3
        row = idx // 3
        mx = cell_w * 0.07
        my = cell_h * 0.07
        box = (
            int(round(col * cell_w + mx)),
            int(round(row * cell_h + my)),
            int(round((col + 1) * cell_w - mx)),
            int(round((row + 1) * cell_h - my)),
        )
        tile = im.crop(box).resize((96, 96), Image.Resampling.LANCZOS)
        dst = OUT / "icons" / name
        tile.save(dst, "PNG", optimize=True)
        print(f"[ICON] {dst} (96x96)")


def slice_equip_icons(src_name: str) -> None:
    src = RAW / src_name
    if not src.exists():
        print(f"[SKIP] missing equip icons {src}")
        return
    im = Image.open(src).convert("RGBA")
    arr = np.array(im)
    h, w, _ = arr.shape
    # Detect bright gold frame pixels to lock onto the exact 4x2 icon grid bounding box
    r, g, b = arr[:, :, 0].astype(int), arr[:, :, 1].astype(int), arr[:, :, 2].astype(int)
    gold = (r > 120) & (g > 95) & (b < 110) & ((r - b) > 35)
    ys, xs = np.where(gold)
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    gw = (x1 - x0) / 4.0
    gh = (y1 - y0) / 2.0
    names = [
        "equip_weapon.png",
        "equip_helmet.png",
        "equip_armor.png",
        "equip_gloves.png",
        "equip_boots.png",
        "equip_necklace.png",
        "equip_ring.png",
        "equip_cape.png",
    ]
    for idx, name in enumerate(names):
        col = idx % 4
        row = idx // 4
        # Trim 5.5% inside each cell to keep clean inner icon artwork
        cx0 = int(round(x0 + col * gw + gw * 0.055))
        cy0 = int(round(y0 + row * gh + gh * 0.055))
        cx1 = int(round(x0 + (col + 1) * gw - gw * 0.055))
        cy1 = int(round(y0 + (row + 1) * gh - gh * 0.055))
        cell = im.crop((cx0, cy0, cx1, cy1))
        side = min(cell.size)
        ox = (cell.size[0] - side) // 2
        oy = (cell.size[1] - side) // 2
        cell = cell.crop((ox, oy, ox + side, oy + side)).resize((96, 96), Image.Resampling.LANCZOS)
        dst = OUT / "icons" / name
        cell.save(dst, "PNG", optimize=True)
        print(f"[EQUIP_ICON] {dst} (96x96)")


def slice_material_icons(src_name: str) -> None:
    src = RAW / src_name
    if not src.exists():
        print(f"[SKIP] missing material icons {src}")
        return
    im = Image.open(src).convert("RGBA")
    w, h = im.size
    hw, hh = w // 2, h // 2
    names = ["mat_sunstone.png", "mat_soul.png", "mat_chaos.png", "mat_rune.png"]
    quads = [(0, 0, hw, hh), (hw, 0, w, hh), (0, hh, hw, h), (hw, hh, w, h)]
    for name, box in zip(names, quads):
        cell = im.crop(box)
        # Trim 8% outer dark padding so crystal fills the icon nicely
        cw, ch = cell.size
        mx, my = int(cw * 0.08), int(ch * 0.08)
        cell = cell.crop((mx, my, cw - mx, ch - my)).resize((96, 96), Image.Resampling.LANCZOS)
        dst = OUT / "icons" / name
        cell.save(dst, "PNG", optimize=True)
        print(f"[MAT_ICON] {dst} (96x96)")


def build_mage_assets() -> None:
    """
    Build cohesive sapphire-starlight Arcane Mage portrait & sprite set from our
    existing hand-painted anime mage base (distinct royal sapphire/gold palette +
    animated levitation stride & spellcast poses + glowing crystal orb), keeping
    identical asset paths so future Nano Banana 2x2 sheets drop in seamlessly.
    """
    # 1. Portrait (192x192): shift purple robe accents cleanly toward starlight sapphire-cyan
    src_p = OUT / "portraits" / "alchemist_portrait.png"
    if src_p.exists():
        im = Image.open(src_p).convert("RGBA")
        arr = np.array(im, dtype=np.float32)
        r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
        # Shift purple/violet robe tones (high B & R, lower G) toward luminous royal sapphire
        purple_mask = (b > 75) & (r > 55) & (b > g + 12) & ((r - g) > 10)
        arr[purple_mask, 0] = np.clip(r[purple_mask] * 0.62, 0, 255)
        arr[purple_mask, 1] = np.clip(g[purple_mask] * 1.18 + 18, 0, 255)
        arr[purple_mask, 2] = np.clip(b[purple_mask] * 1.14 + 14, 0, 255)
        out_p = Image.fromarray(arr.astype(np.uint8), "RGBA")
        out_p.save(OUT / "portraits" / "mage_portrait.png", "PNG", optimize=True)
        print("[MAGE] portrait saved (192x192)")

    # 2. Full-body sprites: idle + 4 gliding walk frames + spellcast pose
    src_s = OUT / "sprites" / "npc_alchemist.png"
    if src_s.exists():
        base = Image.open(src_s).convert("RGBA")
        arr = np.array(base, dtype=np.float32)
        r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
        purple_mask = (a > 64) & (b > 60) & (r > 45) & (b > g + 8)
        arr[purple_mask, 0] = np.clip(r[purple_mask] * 0.56, 0, 255)
        arr[purple_mask, 1] = np.clip(g[purple_mask] * 1.24 + 22, 0, 255)
        arr[purple_mask, 2] = np.clip(b[purple_mask] * 1.18 + 20, 0, 255)
        sapphire_mage = Image.fromarray(arr.astype(np.uint8), "RGBA")

        # Place into clean padded 194x204 frame matching hero_walk proportions
        def make_pose(angle_deg: float, lift_y: int, orb_dx: int, orb_dy: int, orb_r: int) -> Image.Image:
            canvas = Image.new("RGBA", (194, 204), (0, 0, 0, 0))
            rot = sapphire_mage.rotate(angle_deg, resample=Image.Resampling.BICUBIC, expand=True)
            px = (194 - rot.width) // 2
            py = 204 - 8 - rot.height - lift_y
            canvas.paste(rot, (px, max(0, py)), rot)
            # Paint luminous floating starlight crystal orb beside hand
            ca = np.array(canvas, dtype=np.float32)
            ox, oy = 97 + orb_dx, 92 + orb_dy - lift_y
            yy, xx = np.ogrid[:204, :194]
            dist = np.sqrt((xx - ox) ** 2 + (yy - oy) ** 2)
            glow = np.clip(1.0 - dist / (orb_r * 2.4), 0.0, 1.0) ** 2
            core = np.clip(1.0 - dist / max(1.0, orb_r * 0.85), 0.0, 1.0)
            # Additive cyan-white starlight orb
            ca[:, :, 0] = np.clip(ca[:, :, 0] + glow * 90 + core * 220, 0, 255)
            ca[:, :, 1] = np.clip(ca[:, :, 1] + glow * 210 + core * 245, 0, 255)
            ca[:, :, 2] = np.clip(ca[:, :, 2] + glow * 255 + core * 255, 0, 255)
            ca[:, :, 3] = np.clip(np.maximum(ca[:, :, 3], (glow * 210 + core * 255)), 0, 255)
            return Image.fromarray(ca.astype(np.uint8), "RGBA")

        make_pose(0.0, 2, 38, -8, 10).save(OUT / "sprites" / "mage_idle.png", "PNG", optimize=True)
        make_pose(-5.5, 8, 44, -14, 11).save(OUT / "sprites" / "mage_walk_0.png", "PNG", optimize=True)
        make_pose(-3.0, 4, 40, -10, 10).save(OUT / "sprites" / "mage_walk_1.png", "PNG", optimize=True)
        make_pose(-6.5, 10, 46, -16, 11).save(OUT / "sprites" / "mage_walk_2.png", "PNG", optimize=True)
        make_pose(-2.5, 5, 42, -11, 10).save(OUT / "sprites" / "mage_walk_3.png", "PNG", optimize=True)
        make_pose(-8.0, 6, 56, -18, 15).save(OUT / "sprites" / "mage_cast.png", "PNG", optimize=True)
        print("[MAGE] idle + 4 gliding walk frames + cast sprite saved")


def main() -> None:
    ensure_dirs()
    process_bg("town_panorama_raw_1798019692267.jpg", "town_bg.png", 1920, 1080)
    process_bg("wilds_panorama_raw_1798019689971.jpg", "wilds_bg.png", 1920, 1080)
    process_bg("sanctum_bg_1798016931613.jpg", "sanctum_bg.png", 1920, 1080)
    process_bg("crypt_panorama_raw_v3_1798029823391.jpg", "crypt_bg.png", 1920, 1080)
    process_bg("volcano_panorama_raw_1798029766980.jpg", "volcano_bg.png", 1920, 1080)
    process_portrait("hero_portrait_1798016910716.jpg", "hero_portrait.png", 192)
    process_portrait("alchemist_portrait_1798017023633.jpg", "alchemist_portrait.png", 192)
    process_portrait("blacksmith_portrait_1798017021886.jpg", "blacksmith_portrait.png", 192)
    chroma_key_extract("hero_idle_raw_1798016914165.jpg", "hero_idle.png", "green", 185)
    chroma_key_extract("hero_attack_raw_1798016998337.jpg", "hero_attack.png", "green", 185)
    slice_hero_walk_sheet("hero_walk_sheet_v2_1798018382209.jpg", 188)
    slice_2x2_sheet(
        "hero_combat_sheet_1798026952473.jpg",
        ["hero_atk_1.png", "hero_atk_2.png", "hero_atk_3.png", "hero_guard.png"],
        "green",
        205,
    )
    slice_2x2_sheet(
        "goblin_anim_sheet_1798026927758.jpg",
        ["goblin_walk_0.png", "goblin_walk_1.png", "goblin_windup.png", "goblin_attack.png"],
        "magenta",
        158,
    )
    slice_2x2_sheet(
        "knight_anim_sheet_1798026933585.jpg",
        ["knight_walk_0.png", "knight_walk_1.png", "knight_windup.png", "knight_attack.png"],
        "green",
        228,
    )
    slice_2x2_sheet(
        "boss_anim_sheet_1798027477838.jpg",
        ["boss_hover.png", "boss_charge.png", "boss_cast.png", "boss_cleave.png"],
        "green",
        305,
    )
    slice_2x2_sheet(
        "boss_wraith_sheet_1798029770147.jpg",
        ["wraith_hover.png", "wraith_charge.png", "wraith_cast.png", "wraith_cleave.png"],
        "green",
        305,
    )
    slice_2x2_sheet(
        "boss_golem_sheet_1798029834514.jpg",
        ["golem_hover.png", "golem_charge.png", "golem_cast.png", "golem_cleave.png"],
        "green",
        325,
    )
    chroma_key_extract("npc_alchemist_raw_1798016956409.jpg", "npc_alchemist.png", "green", 175)
    chroma_key_extract("npc_blacksmith_raw_1798016954181.jpg", "npc_blacksmith.png", "green", 195)
    chroma_key_extract("npc_merchant_raw_1798017020995.jpg", "npc_merchant.png", "green", 175)
    chroma_key_extract("enemy_goblin_raw_1798016958418.jpg", "enemy_goblin.png", "magenta", 145)
    chroma_key_extract("enemy_knight_raw_1798016957959.jpg", "enemy_knight.png", "green", 210)
    chroma_key_extract("boss_malakor_raw_1798016965120.jpg", "boss_malakor.png", "green", 280)
    slice_skill_icons()
    slice_equip_icons("equip_icons_sheet_1798019691616.jpg")
    slice_material_icons("material_icons_sheet_1798019686638.jpg")
    build_mage_assets()


if __name__ == "__main__":
    main()
