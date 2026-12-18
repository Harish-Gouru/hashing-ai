"""Reranker: a small open-source Hugging Face model that sorts search results.

Vector search finds pieces of text that are *similar* to the question. A reranker
(a cross-encoder) reads the question and each piece together, and scores how
well that piece *answers* the question. We take more pieces from vector search,
let the reranker sort them, and keep only the best ones.

The model runs inside our backend: no API key and no cost per call.
Turn it on with RERANK=on. It is off by default.
"""
import os
import threading
import time

from tracing import record_call

RERANK_ON = os.environ.get("RERANK", "off").strip().lower() in ("on", "true", "1", "yes")
RERANK_MODEL = os.environ.get("RERANK_MODEL") or "Xenova/ms-marco-MiniLM-L-6-v2"
# Where the downloaded model is kept, so it is downloaded only once.
CACHE_DIR = os.environ.get("RERANK_CACHE") or None
# How many pieces vector search finds for the reranker to sort.
CANDIDATES = int(os.environ.get("RERANK_CANDIDATES", "12"))

_model = None
_lock = threading.Lock()


def get_model():
    """Load the model the first time it is needed (it is about 80 MB)."""
    global _model
    with _lock:
        if _model is None:
            # Imported here, so the app works without this package when RERANK is off.
            from fastembed.rerank.cross_encoder import TextCrossEncoder

            _model = TextCrossEncoder(RERANK_MODEL, cache_dir=CACHE_DIR, threads=1)
    return _model


def rerank(question: str, pieces: list[dict], keep: int) -> list[dict]:
    """Sort pieces from best to worst answer, and keep the best ones.

    If the reranker fails, the order from vector search is used, so a question
    still gets an answer.
    """
    if not RERANK_ON or len(pieces) <= 1:
        return pieces[:keep]
    start = time.perf_counter()
    try:
        scores = [float(s) for s in get_model().rerank(question, [p["content"] for p in pieces])]
    except Exception as error:  # noqa: BLE001 - fall back to vector search order
        milliseconds = int((time.perf_counter() - start) * 1000)
        record_call("rerank", RERANK_MODEL, milliseconds, error=type(error).__name__)
        print(f"Reranker failed, using vector search order: {error}")
        return pieces[:keep]
    record_call("rerank", RERANK_MODEL, int((time.perf_counter() - start) * 1000))
    best_first = sorted(range(len(pieces)), key=lambda i: scores[i], reverse=True)
    return [pieces[i] for i in best_first[:keep]]
