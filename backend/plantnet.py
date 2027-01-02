import io

import requests
from PIL import Image, ImageOps
from config import PLANTNET_API_KEY, PLANTNET_PROJECT


PLANTNET_URL = "https://my-api.plantnet.org/v2/identify/"
ORGANS = ("leaf", "flower", "fruit", "bark", "auto")

# Below this best score the regional flora has probably missed the plant
# (a planted exotic, for example), so every species is searched as well.
WIDEN_BELOW = 0.2


def to_jpeg(image_path):
    """Pl@ntNet accepts only JPEG and PNG, so send every photo as a modest JPEG."""
    with Image.open(image_path) as image:
        image = ImageOps.exif_transpose(image)  # keep phone photos the right way up
        image.thumbnail((1600, 1600))
        image = image.convert("RGBA")
        flat = Image.new("RGB", image.size, "white")  # no see-through areas
        flat.paste(image, mask=image.getchannel("A"))
    buffer = io.BytesIO()
    flat.save(buffer, "JPEG", quality=90)
    return buffer.getvalue()


def _ask(project, images, organs):
    response = requests.post(
        PLANTNET_URL + project,
        params={"api-key": PLANTNET_API_KEY, "include-related-images": "true", "nb-results": 5},
        files=[("images", (f"plant{i}.jpg", image, "image/jpeg"))
               for i, image in enumerate(images)],
        data={"organs": organs},  # one per photo, same order
        timeout=50,
    )
    response.raise_for_status()
    return response.json()


def _top_score(data):
    results = data.get("results") or []
    return results[0].get("score", 0) if results else 0


def identify_plant(image_paths, organs=None):
    if not PLANTNET_API_KEY:
        raise ValueError("PLANTNET_API_KEY is missing from .env")

    images = [to_jpeg(path) for path in image_paths]
    organs = organs or ["auto"] * len(images)

    if PLANTNET_PROJECT == "all":
        return _ask("all", images, organs)

    try:
        regional = _ask(PLANTNET_PROJECT, images, organs)
    except requests.HTTPError as e:
        # 404: nothing found in this flora (or a wrong project name)
        if e.response is None or e.response.status_code != 404:
            raise
        return _ask("all", images, organs)

    if _top_score(regional) >= WIDEN_BELOW:
        return regional

    try:
        wider = _ask("all", images, organs)
    except requests.RequestException:
        return regional
    return wider if _top_score(wider) > _top_score(regional) else regional
