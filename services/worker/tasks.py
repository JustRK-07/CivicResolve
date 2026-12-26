import os

from celery import Celery
from dotenv import load_dotenv

load_dotenv()
app = Celery("civic", broker=os.environ["REDIS_URL"])


@app.task
def health():
    return "ok"
