import os
from dotenv import load_dotenv

load_dotenv()

PLANTNET_API_KEY = os.getenv("PLANTNET_API_KEY")

# Flora to search first. Set PLANTNET_PROJECT=all in .env to search every species.
PLANTNET_PROJECT = os.getenv("PLANTNET_PROJECT") or "k-indian-subcontinent"