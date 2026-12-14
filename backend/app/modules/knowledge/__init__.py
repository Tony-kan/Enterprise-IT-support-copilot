"""Enterprise knowledge management (PROJECT_OVERVIEW.md §4.2, §7.2).

Implemented (roadmap step 3): IT administrators upload documents (PDF, DOCX,
TXT, MD, checked on upload), describe them (category, owner, review dates),
set who may read them (everyone, or listed departments and roles), replace
them with new versions and archive them. Files go to S3-compatible storage
(ADR 0013). Anyone may download a document they are allowed to read; the rule
lives in `permissions.py` as one SQL condition, for retrieval to reuse.

Planned: processing documents for search (step 4), and answers from them (§7.4).
"""
