import json
import sys
from PIL import Image

images = {}
for path in json.load(sys.stdin):
    try:
        with Image.open(path, formats=["PNG", "JPEG", "WEBP"]) as image:
            image.verify()
        with Image.open(path) as image:
            image.load()
            images[path] = {
                "format": image.format,
                "width": image.width,
                "height": image.height,
                "frames": getattr(image, "n_frames", 1),
            }
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as error:
        images[path] = {"error": str(error)}
print(json.dumps(images))
