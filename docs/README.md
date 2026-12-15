# Documentation

Technical documentation for the Enterprise IT Support Copilot. For *what* the
product is and why it exists, start with
[PROJECT_OVERVIEW.md](../PROJECT_OVERVIEW.md). These documents cover *how* it
is built.

| Document | Contents |
|---|---|
| [development.md](development.md) | Local setup, running both applications, checks, CI |
| [architecture/overview.md](architecture/overview.md) | What exists today, the target architecture and the retrieval-routing diagram |
| [api/README.md](api/README.md) | HTTP API conventions and the current endpoint list |
| [evaluation.md](evaluation.md) | How quality is measured: the retrieval evaluation and its latest results |
| [design/frontend-prototype.md](design/frontend-prototype.md) | ITSC's design tokens, screens and the clickable prototype's build plan |
| [adr/](adr/README.md) | Architecture decision records |

## Keeping these documents honest

- Mark every capability as **implemented** or **planned**. Planned work is
  described as planned, never in the present tense.
- When a decision is made or reversed, add an ADR rather than editing history
  out of an old one.
- When an endpoint is added or changed, update [api/README.md](api/README.md)
  in the same commit.
