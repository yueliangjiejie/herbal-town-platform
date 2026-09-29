"""Export the current human review decisions from the production database.

Run with the deployed clinic backend as the working directory. Output is a
release input, not a publication or an approval decision.
"""

import json
import sys

from app.core.database import SessionLocal
from app.routers.food_medicinal_reviews import _food_medicinal_review_snapshot


with SessionLocal() as db:
    snapshot = _food_medicinal_review_snapshot(db, include_all=True)

json.dump(snapshot, sys.stdout, ensure_ascii=False, indent=2)
sys.stdout.write("\n")
