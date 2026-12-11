"""Document ingestion (PROJECT_OVERVIEW.md §7.3).

The asynchronous pipeline from an uploaded file to searchable,
permission-tagged chunks: validation, storage, parsing and OCR, chunking,
embedding. Runs in background workers, never inside a request.

Status: planned. The router is mounted but has no routes yet.
"""
