"""Agentic IT support (PROJECT_OVERVIEW.md §7.5, §7.6, §9, §18.3).

The LangGraph support agent: classification, retrieval routing, evidence
evaluation, guided troubleshooting and grounded answers. Tools are limited to
execution Levels 1 and 2 and check permissions independently of the model.

Status: grounded answers (roadmap step 6, ADR 0016) and guided
troubleshooting (step 7, ADR 0017) are built. Each turn is a LangGraph
workflow (workflow.py): understand the message, ask one clarifying question
or retrieve, then answer or write cited steps that the application walks
through one at a time. Everything is level 1, read-only. Tools that create
tickets and escalate are planned (step 8).
"""
