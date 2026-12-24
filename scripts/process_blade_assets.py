from pathlib import Path
import numpy as np
from PIL import Image

BRAIN = Path(r"C:\Users\zw_47\.gemini\antigravity\brain\5c3cfe57-6e04-42ac-b1fa-cdb7829d65fa")
OUT = Path(r"E:\code\games\dnf-web\public\assets")


def chroma_key_green_clean(im: Image.Image) -> Image.Image:
    """
    Global chroma-key green removal (exterior + enclosed interior pockets)
    tailored for the silver/white/gold/crimson Imperial Female Swordsman
    who has ZERO green in her outfit. Eliminates dark-green interior blobs!
    """
    im = im.convert("RGBA")
    arr = np.array(im, dtype=np.int16)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    max_rb = np.maximum(r, b)
    green_dom = g - max_rb

    # 1) Pure/strong chroma green anywhere (exterior + enclosed pockets between hair/cape/legs)
    hard_green = ((green_dom > 32) & (g > 85)) | ((r < 95) & (b < 95) & (g > 155))
    # 2) Soft anti-aliased green fringe transition band -> proportional alpha
    soft_green = (~hard_green) & (green_dom > 12) & (g > 70)

    out = arr.copy()
    out[hard_green, 3] = 0

    # Soft alpha fade on green fringe pixels
    if np.any(soft_green):
        ratio = np.clip((32 - green_dom[soft_green]) / 20.0, 0.0, 1.0)
        out[soft_green, 3] = (out[soft_green, 3] * ratio).astype(np.int16)

    # Despill any remaining green tint on semi-transparent/edge pixels
    fg = out[:, :, 3] > 0
    spill = fg & (out[:, :, 1] > max_rb + 6)
    out[spill, 1] = max_rb[spill]

    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")


def align_sprite_by_feet(im: Image.Image, target_body_h: int = 204, sword_above_head_ratio: float = 1.0) -> Image.Image:
    """
    Crop to non-transparent bbox, scale so character body height is consistent,
    and horizontally pad so the character's FEET center is locked at exact X = 0.5!
    This prevents the character body from jumping backward when swinging an oversized greatsword.
    """
    bbox = im.getbbox()
    if not bbox:
        return im
    cropped = im.crop(bbox)
    cw, ch = cropped.size

    target_h = int(round(target_body_h * sword_above_head_ratio))
    scale = target_h / max(1, ch)
    nw = max(1, int(round(cw * scale)))
    resized = cropped.resize((nw, target_h), Image.Resampling.LANCZOS)

    # Compute foot center X from bottom 16% of visible pixels
    alpha = np.array(resized)[:, :, 3]
    foot_band_top = int(target_h * 0.84)
    ys, xs = np.where(alpha[foot_band_top:, :] > 40)
    if len(xs) > 0:
        foot_cx = int(round((xs.min() + xs.max()) * 0.5))
    else:
        foot_cx = nw // 2

    pad_y = 8
    half_w = max(foot_cx, nw - foot_cx) + 10
    canvas_w = half_w * 2
    canvas_h = target_h + pad_y

    canvas = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    paste_x = half_w - foot_cx
    canvas.paste(resized, (paste_x, pad_y), resized)
    return canvas


def split_4frame_sheet(src: Path) -> list[Image.Image]:
    im = chroma_key_green_clean(Image.open(src))
    w, h = im.size
    alpha = np.array(im)[:, :, 3]
    col_has_px = alpha.max(axis=0) > 25

    # Find contiguous horizontal segments (4 characters)
    segments: list[tuple[int, int]] = []
    in_seg = False
    start = 0
    for x in range(w):
        if col_has_px[x] and not in_seg:
            in_seg = True
            start = x
        elif not col_has_px[x] and in_seg:
            in_seg = False
            if x - start > w * 0.08:
                segments.append((start, x))
    if in_seg and w - start > w * 0.08:
        segments.append((start, w))

    if len(segments) != 4:
        # Fallback to equal quarters
        q = w // 4
        segments = [(i * q, (i + 1) * q) for i in range(4)]

    frames = []
    for x0, x1 in segments:
        cell = im.crop((max(0, x0 - 4), 0, min(w, x1 + 4), h))
        frames.append(align_sprite_by_feet(cell, target_body_h=204))
    return frames


def main() -> None:
    sprites_dir = OUT / "sprites"

    # 1) Re-process idle with clean interior green removal & foot-center alignment
    idle_raw = chroma_key_green_clean(Image.open(BRAIN / "dnf_majesty_crimson_silver_swordsman_1798106614750.jpg"))
    idle = align_sprite_by_feet(idle_raw, target_body_h=204, sword_above_head_ratio=1.08)
    idle.save(sprites_dir / "blade_idle.png", "PNG", optimize=True)
    print(f"[IDLE] blade_idle.png {idle.size}")

    # 2) Slice cohesive 4-frame walk cycle
    walk_frames = split_4frame_sheet(BRAIN / "dnf_majesty_run_sprite_sheet_1798117541793.jpg")
    for idx, wf in enumerate(walk_frames):
        dst = sprites_dir / f"blade_walk_{idx}.png"
        wf.save(dst, "PNG", optimize=True)
        print(f"[WALK] {dst.name} {wf.size}")

    # 3) Process 3 distinct clean combat attack poses (NO baked-in fire blobs, foot-centered!)
    atk1_raw = chroma_key_green_clean(Image.open(BRAIN / "dnf_majesty_attack1_horizontal_cleave_1798117567971.jpg"))
    atk1 = align_sprite_by_feet(atk1_raw, target_body_h=204, sword_above_head_ratio=1.0)
    atk1.save(sprites_dir / "blade_attack.png", "PNG", optimize=True)
    print(f"[ATK1] blade_attack.png {atk1.size}")

    atk2_raw = chroma_key_green_clean(Image.open(BRAIN / "dnf_majesty_attack2_uppercut_slash_1798117544859.jpg"))
    atk2 = align_sprite_by_feet(atk2_raw, target_body_h=204, sword_above_head_ratio=1.22)
    atk2.save(sprites_dir / "blade_atk_2.png", "PNG", optimize=True)
    print(f"[ATK2] blade_atk_2.png {atk2.size}")

    atk3_raw = chroma_key_green_clean(Image.open(BRAIN / "dnf_majesty_attack3_downward_cleave_1798117536428.jpg"))
    atk3 = align_sprite_by_feet(atk3_raw, target_body_h=204, sword_above_head_ratio=1.04)
    atk3.save(sprites_dir / "blade_atk_3.png", "PNG", optimize=True)
    print(f"[ATK3] blade_atk_3.png {atk3.size}")


if __name__ == "__main__":
    main()
