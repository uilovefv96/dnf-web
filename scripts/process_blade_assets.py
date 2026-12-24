from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

BRAIN = Path(r"C:\Users\zw_47\.gemini\antigravity\brain\5c3cfe57-6e04-42ac-b1fa-cdb7829d65fa")
OUT = Path(r"E:\code\games\dnf-web\public\assets")


def chroma_key_green(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    arr = np.array(im, dtype=np.int16)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    corners = [arr[2, 2, :3], arr[2, w - 3, :3], arr[h - 3, 2, :3], arr[h - 3, w - 3, :3]]
    bg_rgb = np.median(np.array(corners), axis=0)
    dist_bg = np.sqrt((r - bg_rgb[0]) ** 2 + (g - bg_rgb[1]) ** 2 + (b - bg_rgb[2]) ** 2)
    is_key = (((g - np.maximum(r, b)) > 34) & (g > 85)) | (dist_bg < 72)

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

    out = arr.copy()
    out[bg_mask, 3] = 0

    # Despill green fringe along edge pixels
    fg = ~bg_mask
    spill = fg & (out[:, :, 1] > np.maximum(out[:, :, 0], out[:, :, 2]) + 10)
    out[spill, 1] = np.maximum(out[spill, 0], out[spill, 2])

    return Image.fromarray(out.astype(np.uint8), "RGBA")


def crop_and_scale_sprite(im: Image.Image, target_h: int) -> Image.Image:
    bbox = im.getbbox()
    if not bbox:
        return im
    cropped = im.crop(bbox)
    cw, ch = cropped.size
    scale = target_h / max(1, ch)
    nw = max(1, int(round(cw * scale)))
    resized = cropped.resize((nw, target_h), Image.Resampling.LANCZOS)
    pad = 8
    canvas = Image.new("RGBA", (nw + pad * 2, target_h + pad), (0, 0, 0, 0))
    canvas.paste(resized, (pad, pad), resized)
    return canvas


def process_portrait(src: Path, dst: Path, size: int = 192) -> None:
    im = Image.open(src).convert("RGBA")
    sw, sh = im.size
    side = min(sw, sh)
    left = (sw - side) // 2
    top = int((sh - side) * 0.2)
    im = im.crop((left, top, left + side, top + side)).resize((size, size), Image.Resampling.LANCZOS)
    im.save(dst, "PNG", optimize=True)
    print(f"[PORTRAIT] {dst.name} {im.size}")


def slice_2x2(src: Path, names: list[str], size: int = 96) -> None:
    im = Image.open(src).convert("RGBA")
    w, h = im.size
    hw, hh = w // 2, h // 2
    inset_x = int(hw * 0.05)
    inset_y = int(hh * 0.05)
    coords = [
        (inset_x, inset_y, hw - inset_x, hh - inset_y),
        (hw + inset_x, inset_y, w - inset_x, hh - inset_y),
        (inset_x, hh + inset_y, hw - inset_x, h - inset_y),
        (hw + inset_x, hh + inset_y, w - inset_x, h - inset_y),
    ]
    for name, box in zip(names, coords):
        cell = im.crop(box).resize((size, size), Image.Resampling.LANCZOS)
        dst = OUT / "icons" / name
        cell.save(dst, "PNG", optimize=True)
        print(f"[ICON] {dst.name} {cell.size}")


def main() -> None:
    process_portrait(
        BRAIN / "dnf_imperial_sword_master_portrait_1798106615895.jpg",
        OUT / "portraits" / "blade_portrait.png",
    )

    idle_raw = chroma_key_green(Image.open(BRAIN / "dnf_majesty_crimson_silver_swordsman_1798106614750.jpg"))
    idle = crop_and_scale_sprite(idle_raw, target_h=204)
    idle.save(OUT / "sprites" / "blade_idle.png", "PNG", optimize=True)
    print(f"[SPRITE] blade_idle.png {idle.size}")

    atk_raw = chroma_key_green(Image.open(BRAIN / "female_slayer_slash_sprite_v2_1798106647009.jpg"))
    atk = crop_and_scale_sprite(atk_raw, target_h=224)
    atk.save(OUT / "sprites" / "blade_attack.png", "PNG", optimize=True)
    print(f"[SPRITE] blade_attack.png {atk.size}")

    # Check if run sprite exists; if so process it, otherwise create subtle stride variant
    run_candidates = sorted(BRAIN.glob("*run*.jpg")) + sorted(BRAIN.glob("*dash*.jpg")) + sorted(BRAIN.glob("*stride*.jpg"))
    run_src = next((p for p in reversed(run_candidates) if p.stat().st_mtime > (BRAIN / "dnf_majesty_crimson_silver_swordsman_1798106614750.jpg").stat().st_mtime), None)
    if run_src:
        run_raw = chroma_key_green(Image.open(run_src))
        run_im = crop_and_scale_sprite(run_raw, target_h=204)
        run_im.save(OUT / "sprites" / "blade_walk_0.png", "PNG", optimize=True)
        print(f"[SPRITE] blade_walk_0.png {run_im.size} from {run_src.name}")
    else:
        idle.save(OUT / "sprites" / "blade_walk_0.png", "PNG", optimize=True)
        print("[SPRITE] blade_walk_0.png fallback to idle")

    slice_2x2(
        BRAIN / "imperial_swordsman_skill_icons_2x2_1798106734349.jpg",
        ["icon_blade_1.png", "icon_blade_2.png", "icon_blade_3.png", "icon_blade_4.png"],
    )
    slice_2x2(
        BRAIN / "imperial_swordsman_equipment_icons_1798106734104.jpg",
        ["equip_blade_weapon.png", "equip_blade_helmet.png", "equip_blade_armor.png", "equip_blade_cape.png"],
    )


if __name__ == "__main__":
    main()
