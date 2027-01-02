from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path
import logging
import requests
import shutil
import tempfile

from recognition import recognize_plant
from plantnet import ORGANS
from medicine_routes import router as medicine_router
from portal import app as portal_app


ALLOWED_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
MAX_BYTES = 10 * 1024 * 1024  # 10 MB


app = FastAPI(
    title="Tribal Doctor",
    description="Plant recognition API for Tribal Doctor",
    version="1.0.0"
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(medicine_router)


@app.get("/health")
def health():
    return {"message": "Tribal Doctor is running"}


# Plain `def` (not `async def`): FastAPI runs it in a worker thread, so the
# blocking Pl@ntNet / Wikipedia requests don't freeze the whole server.
@app.post("/identify")
def identify(
    file: list[UploadFile] = File(...),
    organs: list[str] = Form(default=[]),  # plant part shown in each photo
):

    if len(file) > 5:
        raise HTTPException(status_code=400, detail="Please upload at most 5 photos.")

    if any(f.content_type not in ALLOWED_TYPES for f in file):
        raise HTTPException(
            status_code=400,
            detail="Please upload JPG, PNG or WEBP images."
        )

    if organs and (len(organs) != len(file) or any(o not in ORGANS for o in organs)):
        raise HTTPException(status_code=400, detail="Each photo needs one valid plant part.")

    # Save to the OS temp folder, NOT the project folder, so Live Server does
    # not refresh mid-request. Random names: never trust the client's filename.
    paths = []

    try:
        for upload in file:
            with tempfile.NamedTemporaryFile(
                delete=False, suffix=ALLOWED_TYPES[upload.content_type]
            ) as buffer:
                paths.append(Path(buffer.name))
                shutil.copyfileobj(upload.file, buffer)

            if paths[-1].stat().st_size > MAX_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="Image is too large. Please keep it under 10 MB."
                )

        return recognize_plant([str(p) for p in paths], organs)

    except HTTPException:
        raise

    except requests.HTTPError as e:
        # Pl@ntNet answers 404 when it finds no plant in the photo.
        if e.response is not None and e.response.status_code == 404:
            return {
                "success": False,
                "message": "Pl@ntNet could not find a plant in this photo."
            }
        # Never send the error text to the browser: it contains the API key.
        status = e.response.status_code if e.response is not None else "?"
        logging.error("Pl@ntNet returned %s", status)
        message = ("The daily identification limit is used up. Try again tomorrow." if status == 429
                   else "The identification service could not read this photo.")
        raise HTTPException(status_code=502, detail=message)

    except Exception as e:
        logging.error("Identification failed: %s", type(e).__name__)
        raise HTTPException(status_code=500, detail="Identification failed. Please try again.")

    finally:
        # The images are only needed for this one request.
        for path in paths:
            path.unlink(missing_ok=True)


# The website, mounted last so the routes above win.
app.mount("/", portal_app)
