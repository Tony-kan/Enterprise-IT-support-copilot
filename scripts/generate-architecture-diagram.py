"""Generate docs/architecture/agentic-rag-architecture.svg.

The diagram is hand-laid-out SVG; edit the coordinates and text here, then run
from the repository root:

    python3 scripts/generate-architecture-diagram.py docs/architecture/agentic-rag-architecture.svg
"""
import sys
from xml.sax.saxutils import escape

W, H = 1600, 1110
FONT = "Inter, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

C = {
    "purple": ("#f6f1ff", "#8b5cf6"),
    "blue": ("#eef5ff", "#3b82f6"),
    "green": ("#eefaf2", "#16a34a"),
    "amber": ("#fff8e6", "#d99a00"),
    "rose": ("#fff1f2", "#e11d48"),
    "teal": ("#ecfbfa", "#0d9488"),
    "slate": ("#f8fafc", "#64748b"),
}
EDGE = {
    "flow": "#3b82f6",
    "good": "#16a34a",
    "weak": "#dc2626",
    "direct": "#8b5cf6",
    "data": "#94a3b8",
    "answer": "#0d9488",
}
TEXT = "#1e293b"
MUTED = "#475569"

out: list[str] = []


def t(x, y, s, size=12.5, weight=400, fill=TEXT, anchor="start", style=""):
    out.append(
        f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" '
        f'fill="{fill}" text-anchor="{anchor}"{style}>{escape(s)}</text>'
    )


def rich(x, y, parts, size=12.5, anchor="start"):
    spans = "".join(
        f'<tspan fill="{c}" font-weight="{w}">{escape(s)}</tspan>' for s, c, w in parts
    )
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}">{spans}</text>')


def chip(x, y, label, color):
    w = 7.2 * len(label) + 14
    out.append(
        f'<rect x="{x}" y="{y}" width="{w}" height="18" rx="9" fill="#ffffff" '
        f'stroke="{color}" stroke-width="1"/>'
    )
    t(x + w / 2, y + 13, label, size=10.5, weight=600, fill=color, anchor="middle")
    return w


def node(x, y, w, h, color, num, title, lines, chips=(), mono=False):
    fill, stroke = C[color]
    out.append(
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{fill}" '
        f'stroke="{stroke}" stroke-width="1.6"/>'
    )
    out.append(f'<circle cx="{x + 20}" cy="{y + 22}" r="12" fill="{stroke}"/>')
    t(x + 20, y + 26.5, str(num), size=12, weight=700, fill="#ffffff", anchor="middle")
    titles = title if isinstance(title, (list, tuple)) else [title]
    ty = y + 27
    for i, line in enumerate(titles):
        style = f' font-family="JetBrains Mono, Consolas, monospace"' if mono and i == 0 else ""
        t(x + 40, ty, line, size=14 if not (mono and i == 0) else 11.8, weight=700, style=style)
        ty += 18
    ly = ty + 8
    for line in lines:
        if isinstance(line, list):
            rich(x + 14, ly, line)
        else:
            t(x + 14, ly, line, fill=MUTED)
        ly += 16.5
    cx = x + 14
    for label, col in chips:
        cx += chip(cx, y + h - 28, label, col) + 6


def path(points, kind, dashed=False, width=2):
    d = "M " + " L ".join(f"{px} {py}" for px, py in points)
    dash = ' stroke-dasharray="6 5"' if dashed else ""
    out.append(
        f'<path d="{d}" fill="none" stroke="{EDGE[kind]}" stroke-width="{width}"'
        f'{dash} stroke-linejoin="round" marker-end="url(#arrow-{kind})"/>'
    )


def label(x, y, s, kind, anchor="start", size=11):
    t(x, y, s, size=size, weight=600, fill=EDGE[kind], anchor=anchor)


# ---------------------------------------------------------------- canvas
out.append(
    f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
    f'font-family="{FONT}" role="img" aria-labelledby="title desc">'
)
out.append('<title id="title">Enterprise IT Support Copilot: agentic RAG component architecture (planned)</title>')
out.append(
    '<desc id="desc">Planned flow from employee question through authorisation, query '
    "classification, sensitivity check, permission-filtered internal retrieval, evidence "
    "evaluation, optional sanitised web search through a provider interface, source "
    "validation, grounded answer generation with labelled citations, and escalation to a "
    "technician when evidence is insufficient.</desc>"
)
out.append("<defs>")
for k, col in EDGE.items():
    out.append(
        f'<marker id="arrow-{k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" '
        f'markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" '
        f'fill="{col}"/></marker>'
    )
out.append("</defs>")
out.append(f'<rect width="{W}" height="{H}" fill="#ffffff"/>')

# ---------------------------------------------------------------- header
t(W / 2, 46, "Enterprise IT Support Copilot: Agentic RAG Component Architecture", size=28, weight=800, anchor="middle")
t(
    W / 2, 74,
    "Authorised internal knowledge first, sanitised web search only when needed and permitted, "
    "and an honest answer when evidence runs out.",
    size=15, fill=MUTED, anchor="middle",
)
out.append('<rect x="1370" y="88" width="206" height="24" rx="12" fill="#fff8e6" stroke="#d99a00"/>')
t(1473, 104.5, "PLANNED · NOT YET IMPLEMENTED", size=11, weight=700, fill="#92400e", anchor="middle")
t(24, 104.5, "Design for PROJECT_OVERVIEW.md §7.4, §7.5 and §18", size=12, fill=MUTED)

# ---------------------------------------------------------------- LangGraph container
out.append(
    '<rect x="386" y="122" width="1002" height="618" rx="16" fill="#fbfcfe" '
    'stroke="#cbd5e1" stroke-width="1.4" stroke-dasharray="7 6"/>'
)
t(406, 150, "LangGraph agent: retrieval routing", size=15, weight=700)
t(675, 150, "(conditional edges; not every step runs for every question)", size=12.5, fill=MUTED)

col = [404, 604, 804, 1004, 1204]
CW = 166
A_Y, A_H = 175, 170
B_Y, B_H = 400, 160

# 1 Employee
node(24, A_Y, 140, A_H, "purple", 1, ["Employee"],
     ["Describes the issue", "in the support chat", "(Next.js frontend)"])
# 2 API & authorisation
node(196, A_Y, 160, A_H, "blue", 2, ["API and", "authorisation"],
     ["FastAPI resolves", "tenant, department", "and roles. Enforces", "every permission."])
# 3 classify
node(col[0], A_Y, CW, A_H, "blue", 3, ["classify_query"],
     ["Internal policy?", "General technical?", "Current public info?", "Too ambiguous?"],
     chips=[("LLM", "#3b82f6")], mono=True)
# 3a clarify
node(col[0], B_Y, CW, 130, "purple", "3a", ["Clarifying", "question"],
     ["Before any retrieval,", "e.g. which application?"])
# 4 sensitivity
node(col[1], A_Y, CW, A_H, "rose", 4, ["check_sensitivity"],
     ["Credentials, personal", "data, internal hosts,", "IPs, configurations.", "Sanitises any query", "bound for the web."],
     mono=True)
# 5 retrieve internal
node(col[2], A_Y, CW, A_H, "green", 5, ["retrieve_internal"],
     ["Hybrid search over", "pgvector, filtered by", "tenant, department", "and document", "permission."],
     mono=True)
# 6 evaluate evidence
node(col[3], A_Y, CW, A_H, "amber", 6, ["evaluate_evidence"],
     ["Relevant? Complete?", "Current? Conflicting?",
      [("Output: ", TEXT, 600), ("sufficient", EDGE["good"], 700)],
      [("or ", MUTED, 400), ("insufficient", EDGE["weak"], 700)]],
     chips=[("LLM", "#3b82f6")], mono=True)
# 7 search external
node(col[2], B_Y, CW, B_H, "blue", 7, ["search_external"],
     ["Web search tool behind", "a provider interface.", "Sanitised query only.", "Level 1, read-only."],
     mono=True)
# 8 validate sources
node(col[3], B_Y, CW, B_H, "amber", 8, ["validate_sources"],
     ["Relevance, credibility", "and freshness. Prefers", "official vendor docs.", "Web text is untrusted."],
     chips=[("LLM", "#3b82f6"), ("rules", "#64748b")], mono=True)
# 9 generate response
node(col[4], A_Y, CW, B_Y + B_H - A_Y, "teal", 9, ["generate_response"],
     ["Answer grounded only", "in the evidence passed", "in, with citations", "labelled:",
      [("  Internal", EDGE["good"], 700), ("  or  ", MUTED, 400), ("External", EDGE["flow"], 700)],
      "and dated.", "",
      "If the evidence is not", "enough, it says so and", "offers escalation.", "",
      "Never answers from", "model memory."],
     chips=[("LLM", "#3b82f6")], mono=True)
# 10 escalation
node(col[3], 600, 366, 120, "purple", 10, ["Ticket and human handover"],
     ["Level 2 tool (§7.7, §7.8). The handover records what was",
      "searched, what was found and why it fell short, so the",
      "technician does not repeat it."])
# 11 answer
node(1414, A_Y, 162, B_Y + B_H - A_Y, "teal", 11, ["Answer to", "the employee"],
     ["A cited answer that", "separates company", "procedure from public", "guidance.", "",
      "Or a plain statement", "that a reliable answer", "could not be", "established, with next", "steps.", "",
      "“Could not check” is", "never worded as", "“nothing found”."])

# ---------------------------------------------------------------- edges
path([(164, 255), (194, 255)], "flow")
path([(356, 255), (402, 255)], "flow")
path([(570, 255), (602, 255)], "flow")
path([(487, 345), (487, 398)], "direct")
label(495, 378, "ambiguous", "direct")
path([(404, 465), (94, 465), (94, 347)], "direct")
label(110, 458, "question back to the employee", "direct")
path([(770, 255), (802, 255)], "flow")
path([(687, 345), (687, 480), (802, 480)], "direct")
label(694, 432, "current public", "direct")
label(694, 446, "info, safe to send", "direct")
path([(970, 255), (1002, 255)], "flow")
path([(1170, 225), (1202, 225)], "good")
path([(1170, 318), (1202, 318)], "weak")
path([(1060, 345), (1060, 372), (887, 372), (887, 398)], "weak")
label(895, 366, "insufficient, web allowed", "weak", size=10.5)
path([(970, 480), (1002, 480)], "flow")
path([(1170, 480), (1202, 480)], "flow")
path([(1370, 300), (1412, 300)], "answer", width=2.4)
path([(1287, 560), (1287, 598)], "weak")
label(1295, 584, "insufficient: escalate", "weak", size=10.5)
path([(1370, 660), (1495, 660), (1495, 562)], "direct")
label(1380, 652, "ticket reference", "direct", size=10.5)
# data access
path([(742, 880), (787, 880), (787, 300), (802, 300)], "data", dashed=True)
label(780, 690, "permission-filtered", "data", anchor="end", size=10.5)
label(780, 704, "query (§7.4)", "data", anchor="end", size=10.5)
path([(887, 560), (887, 802)], "data", dashed=True)
label(895, 690, "sanitised query", "data", size=10.5)
label(895, 704, "+ structured results", "data", size=10.5)

# ---------------------------------------------------------------- ingestion panel
out.append('<rect x="24" y="800" width="738" height="150" rx="14" fill="#f3fbf5" stroke="#16a34a" stroke-width="1.3"/>')
t(40, 826, "KNOWLEDGE INGESTION (private data, Celery workers, asynchronous)", size=12.5, weight=700, fill="#15803d")
steps = [
    ("Documents", ["PDF, DOCX and", "other formats"]),
    ("Validate, store", ["File and security", "checks; object", "storage"]),
    ("Parse and OCR", ["Docling;", "PaddleOCR where", "needed"]),
    ("Chunk, tag, embed", ["Tenant, department,", "permission metadata;", "BGE-M3 candidate"]),
    ("PostgreSQL", ["+ pgvector: vectors,", "metadata and", "permissions"]),
]
for i, (head, body) in enumerate(steps):
    x = 38 + i * 146
    out.append(f'<rect x="{x}" y="842" width="128" height="94" rx="10" fill="#ffffff" stroke="#86efac"/>')
    t(x + 64, 864, head, size=12.5, weight=700, anchor="middle")
    for j, line in enumerate(body):
        t(x + 64, 882 + j * 15, line, size=11, fill=MUTED, anchor="middle")
    if i < len(steps) - 1:
        path([(x + 130, 889), (x + 144, 889)], "good", width=1.6)

# ---------------------------------------------------------------- web search panel
out.append('<rect x="806" y="800" width="196" height="150" rx="14" fill="#eef5ff" stroke="#3b82f6" stroke-width="1.3"/>')
t(904, 826, "WEB SEARCH TOOL", size=12.5, weight=700, fill="#1d4ed8", anchor="middle")
for j, (line, w, f) in enumerate([
    ("Search provider interface", 700, TEXT),
    ("Tavily (initial provider)", 600, TEXT),
    ("Brave Search or Exa later,", 400, MUTED),
    ("without agent changes", 400, MUTED),
    ("Tenant opt-in; every", 400, MUTED),
    ("query audit-logged", 400, MUTED),
]):
    t(904, 848 + j * 16, line, size=11.5, weight=w, fill=f, anchor="middle")

# ---------------------------------------------------------------- LLM panel
out.append('<rect x="1018" y="800" width="196" height="150" rx="14" fill="#f8fafc" stroke="#64748b" stroke-width="1.3"/>')
t(1116, 826, "LLM PROVIDER ADAPTERS", size=12.5, weight=700, fill="#334155", anchor="middle")
for j, (line, w, f) in enumerate([
    ("OpenAI · Google Gemini", 700, TEXT),
    ("Used by the steps", 400, MUTED),
    ("tagged LLM above", 400, MUTED),
    ("Embeddings and reranker", 400, MUTED),
    ("configured separately", 400, MUTED),
    ("(§11)", 400, MUTED),
]):
    t(1116, 848 + j * 16, line, size=11.5, weight=w, fill=f, anchor="middle")

# ---------------------------------------------------------------- legend
out.append('<rect x="1230" y="800" width="346" height="150" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-dasharray="5 4"/>')
t(1246, 822, "LEGEND", size=12, weight=700)
legend = [
    ("flow", False, "Request and retrieval flow"),
    ("good", False, "Evidence sufficient: answer"),
    ("weak", False, "Evidence insufficient: web search if allowed, else answer"),
    ("direct", False, "Direct public lookup, clarification, handover"),
    ("answer", False, "Final answer to the employee"),
    ("data", True, "Data access (permission-filtered or sanitised)"),
]
for i, (k, dashed, s) in enumerate(legend):
    y = 840 + i * 17.5
    dash = ' stroke-dasharray="6 5"' if dashed else ""
    out.append(f'<line x1="1246" y1="{y}" x2="1282" y2="{y}" stroke="{EDGE[k]}" stroke-width="2.2"{dash}/>')
    t(1290, y + 4, s, size=11)

# ---------------------------------------------------------------- cross-cutting + goal
out.append('<rect x="24" y="964" width="1552" height="40" rx="10" fill="#f8fafc" stroke="#cbd5e1"/>')
rich(40, 989, [
    ("Across every step: ", TEXT, 700),
    ("tenant isolation · audit log, including the exact text of every external query · "
     "Langfuse / OpenTelemetry traces · knowledge-gap analytics for administrators (§7.9) · "
     "content from documents, tickets and the web is data, never instructions", MUTED, 400),
], size=12.5)

out.append('<rect x="24" y="1018" width="1552" height="70" rx="12" fill="#fff8e6" stroke="#d99a00"/>')
t(44, 1047, "GOAL", size=14, weight=800, fill="#92400e")
t(104, 1046, "Answer from the knowledge this employee is authorised to see first. Search the web only when it is needed, permitted for the tenant and safe to send.",
  size=13.5, fill=TEXT)
t(104, 1068, "When the evidence is missing, restricted, out of date or unavailable, say which, and hand over to a person. Never guess.",
  size=13.5, fill=TEXT)

out.append("</svg>")
open(sys.argv[1], "w").write("\n".join(out) + "\n")
