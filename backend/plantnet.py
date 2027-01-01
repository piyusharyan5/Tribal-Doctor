import io

import requests
from PIL import Image, ImageOps
from config import PLANTNET_API_KEY


PLANTNET_URL = "https://my-api.plantnet.org/v2/identify/all"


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


def identify_plant(image_paths):
    if not PLANTNET_API_KEY:
        raise ValueError("PLANTNET_API_KEY is missing from .env")

    response = requests.post(
        PLANTNET_URL,
        params={"api-key": PLANTNET_API_KEY},
        files=[("images", (f"plant{i}.jpg", to_jpeg(path), "image/jpeg"))
               for i, path in enumerate(image_paths)],
        data={"organs": ["auto"] * len(image_paths)},  # leaf, flower, fruit or bark
        timeout=60,
    )

    response.raise_for_status()

    return response.json()
