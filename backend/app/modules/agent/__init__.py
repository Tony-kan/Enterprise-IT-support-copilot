"""Agentic IT support (PROJECT_OVERVIEW.md §7.5, §7.6, §9, §18.3).

The LangGraph support agent: classification, retrieval routing, evidence
evaluation, guided troubleshooting and grounded answers. Tools are limited to
execution Levels 1 and 2 and check permissions independently of the model.

Status: grounded answers in conversations are built (roadmap step 6, ADR
0016): retrieval, an answer from permitted passages with citations, and the
evidence state decided by the application. The LangGraph agent, guided
troubleshooting and tools are planned (roadmap steps 7 and 8).
"""
