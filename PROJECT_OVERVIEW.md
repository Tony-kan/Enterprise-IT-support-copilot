# Enterprise IT Support Copilot
## Product Overview, Business Problem and Functional Specification

**Product:** Enterprise IT Support Copilot  
**Product description:** Agentic AI-powered enterprise IT support platform  
**Primary use case:** Internal IT support, troubleshooting and incident resolution  
**Initial reference customer:** Chuma Retail & Distribution Group (CRDG)  
**Customer status:** Fictional reference organization

---

# 1. Problem Statement

Organizations that depend heavily on IT infrastructure and enterprise software must continuously support employees experiencing technical problems.

Internal IT departments maintain extensive technical documentation, including VPN connection instructions, password policies, MFA procedures, software installation rules, laptop troubleshooting guides, network configuration instructions, application access procedures, printer setup guides, and service-desk runbooks.

These documents are often distributed across shared drives, PDF files, Word documents, internal wikis, knowledge bases, and other organizational repositories.

Although this information exists, employees and IT support personnel may struggle to locate the correct documentation when an issue occurs.

For example:

- An employee cannot connect to the corporate VPN while working remotely and does not know which connection procedure applies to their device or operating system.
- An employee repeatedly fails MFA authentication after changing their phone and needs to understand the organization's approved MFA recovery process.
- A new employee cannot access their corporate email, internal applications, or shared resources because their account or permissions have not been configured correctly.
- An employee needs to install approved software but does not know whether they can install it independently or must submit an IT request.
- A staff member experiences a slow laptop, unexpected shutdowns, disk-space warnings, or application crashes and does not know which troubleshooting steps are approved.
- An employee cannot connect to a departmental printer, cannot find the correct printer, or experiences repeated print failures.
- A branch experiences intermittent Wi-Fi or LAN connectivity, affecting multiple employees and business applications.
- A user cannot access an ERP, CRM, HR, inventory management, or other internal business application.
- A cashier reports that a POS terminal cannot communicate with the backend system.
- A warehouse employee reports that a handheld barcode scanner is not synchronizing inventory updates.
- An employee receives an access-denied message when trying to open a shared folder or business resource.
- An IT technician spends time searching through multiple documents and historical tickets to find a previously documented resolution.
- IT support personnel repeatedly investigate similar problems because previous resolutions are not easily discoverable or reusable.

These problems create unnecessary support requests, longer resolution times, repetitive work for IT personnel, inconsistent troubleshooting, and avoidable interruptions to business operations.

## 1.1 The Knowledge Accessibility Problem

The problem is not necessarily that organizations lack technical documentation.

The problem is that employees and IT support personnel cannot always access the right information, understand which procedure applies, or identify the next appropriate action when they need it.

A conventional keyword-based knowledge base requires users to know what to search for and how the relevant documentation describes the problem.

However, employees typically describe problems in everyday language rather than technical terminology.

For example:

- User description: "The internet works, but I cannot open company resources from home."
- Potential technical issue: Corporate VPN connectivity or authentication failure.

- User description: "My phone was replaced, and now the company login keeps asking me to approve something I cannot access."
- Potential technical issue: MFA device enrollment or recovery.

- User description: "I can log into the system, but I cannot see the inventory menu."
- Potential technical issue: Application role assignment or authorization configuration.

The support system must understand the user's description, identify the likely technical issue, and locate the relevant organizational knowledge.

## 1.2 The IT Troubleshooting Problem

Finding a document is not always sufficient to resolve an incident.

IT problems often require several diagnostic steps, clarification, and evaluation of results.

For example, a user reporting that their laptop cannot connect to the corporate network may be experiencing:

- Incorrect Wi-Fi credentials.
- An expired password.
- An authentication problem.
- A disabled wireless adapter.
- A network configuration issue.
- A VPN problem.
- A device compliance restriction.
- A wider network outage.

Providing the same generic troubleshooting instructions for every situation is ineffective.

The system must gather relevant information, distinguish between possible causes, retrieve the appropriate procedures, guide the user through safe diagnostic steps, and determine whether escalation is necessary.

## 1.3 The IT Service Desk Problem

Internal IT teams receive requests through multiple channels, including email, phone calls, messaging applications, and ticketing platforms.

This creates additional challenges:

- Incomplete incident descriptions.
- Missing device, application, or location information.
- Duplicate support requests.
- Incorrect incident categorization.
- Repeated investigations of previously resolved problems.
- Poor visibility into incident status.
- Delayed escalation.
- Inconsistent documentation of troubleshooting activities.
- Difficulty identifying recurring problems and knowledge gaps.

The organization needs a more consistent way to capture, investigate, manage, and resolve internal IT support requests.

## 1.4 The Core Problem

The Enterprise IT Support Copilot addresses the gap between an organization's existing IT knowledge and its ability to use that knowledge effectively during support interactions.

It provides an intelligent interface through which employees can describe IT problems naturally, receive context-aware troubleshooting assistance, and initiate appropriate support workflows.

It also assists IT technicians by making internal technical knowledge, historical incident information, and troubleshooting procedures easier to discover and apply.

---

# 2. Proposed Solution

The Enterprise IT Support Copilot is an AI-powered internal IT support platform that combines:

- Retrieval-Augmented Generation (RAG).
- Agentic AI workflows.
- Enterprise knowledge management.
- Guided troubleshooting.
- IT ticket and incident management.
- Human escalation.
- Enterprise access control and auditability.

Rather than functioning as a conventional chatbot, the system should be capable of managing multi-step support interactions.

An employee describes a problem using natural language. The system interprets the request, identifies the relevant service or technical issue, retrieves authorized internal documentation, and determines how best to assist.

Depending on the issue, it may:

1. Answer a technical question using approved documentation.
2. Ask clarifying questions.
3. Retrieve an appropriate troubleshooting procedure.
4. Guide the employee through the procedure step by step.
5. Evaluate the results of each troubleshooting step.
6. Retrieve additional information when necessary.
7. Create or update an IT support ticket.
8. Escalate unresolved or sensitive issues to a human technician.

The objective is to resolve suitable low-risk IT problems without requiring direct intervention from an IT technician, while improving the quality and efficiency of incidents that require human support.

# 3. Problems the System Must Address

The following issue categories define the initial IT support domain.

## 3.1 Identity, Authentication and Account Access

Typical problems:

- Forgotten or expired passwords.
- Account lockouts.
- Failed authentication.
- MFA enrollment and verification problems.
- Lost or replaced MFA devices.
- Password reset requests.
- Account activation problems.
- Corporate email access failures.
- Unauthorized or missing application permissions.
- Shared folder and network drive access issues.
- New employee account provisioning requests.
- Employee account deactivation requests.

Expected copilot behaviour:

- Identify the account or authentication issue.
- Retrieve the organization's approved password and MFA procedures.
- Guide users through authorized recovery processes.
- Explain access requirements.
- Initiate access requests when necessary.
- Escalate account problems requiring administrator intervention.

The agent must not request passwords, expose authentication secrets, bypass MFA, or independently grant privileged access.

## 3.2 Network and Connectivity

Typical problems:

- Corporate Wi-Fi connection failures.
- Weak or intermittent wireless connectivity.
- LAN connectivity problems.
- VPN connection failures.
- DNS resolution problems.
- IP configuration issues.
- Network drive connection failures.
- Inability to reach internal applications.
- Branch-wide connectivity interruptions.
- Internet connectivity problems.
- Network access restrictions.

Expected copilot behaviour:

- Identify the affected network or service.
- Establish whether the issue affects one user, one device, or multiple users.
- Retrieve approved network troubleshooting documentation.
- Guide the user through safe diagnostic procedures.
- Identify potential wider incidents.
- Escalate infrastructure-level problems to network administrators.

## 3.3 Laptop and Desktop Support

Typical problems:

- Slow computer performance.
- Operating system errors.
- Unexpected shutdowns and restarts.
- Laptop startup failures.
- Disk-space problems.
- Battery and charging problems.
- External monitor connection failures.
- Keyboard, mouse, and peripheral issues.
- Device driver problems.
- Operating system update failures.
- Device configuration issues.
- Device compliance problems.

Expected copilot behaviour:

- Identify the device and symptoms.
- Ask relevant diagnostic questions.
- Retrieve the correct device troubleshooting guide.
- Provide sequential troubleshooting instructions.
- Avoid destructive or unauthorized device operations.
- Escalate hardware failures or issues requiring physical inspection.

## 3.4 Software Installation and Application Support

Typical problems:

- Installing approved business software.
- Application installation failures.
- Software licensing issues.
- Application crashes.
- Application update failures.
- Missing application dependencies.
- Incompatible software versions.
- Access to enterprise applications.
- Configuration problems.
- Application performance issues.

Expected copilot behaviour:

- Identify the affected application.
- Retrieve its approved installation and troubleshooting documentation.
- Check whether the user is authorized to access the application.
- Explain software installation procedures.
- Initiate an installation or access request when required.
- Escalate issues requiring application administrators.

## 3.5 Enterprise Business Applications

Typical problems:

- ERP login failures.
- CRM access issues.
- HR system access problems.
- Inventory management application errors.
- Financial reporting application failures.
- Missing application menus or permissions.
- Data synchronization problems.
- Application service interruptions.
- Integration failures between business systems.

Expected copilot behaviour:

- Identify the affected application and business function.
- Retrieve application-specific documentation.
- Distinguish authentication issues from application errors and authorization problems.
- Guide users through approved troubleshooting.
- Create structured tickets with relevant application and impact information.
- Escalate application-level incidents to the appropriate support team.

## 3.6 Printers and Peripheral Devices

Typical problems:

- Printer unavailable.
- Print jobs stuck in the queue.
- Printer connectivity failures.
- Incorrect printer configuration.
- Scanner not detected.
- Barcode scanner malfunction.
- USB device recognition problems.
- Shared printer access failures.

Expected copilot behaviour:

- Identify the affected device.
- Retrieve relevant setup and troubleshooting procedures.
- Guide users through safe checks.
- Determine whether the issue is device-specific or shared.
- Escalate hardware or infrastructure problems.

## 3.7 Retail and Warehouse Technology

These are additional scenarios associated with the initial fictional retail customer.

Typical problems:

- POS terminal connectivity failures.
- POS application crashes.
- Payment terminal communication problems.
- Barcode scanner failures.
- Handheld inventory scanner synchronization issues.
- Warehouse management system access problems.
- Stock synchronization failures.
- Branch network outages.
- Receipt printer failures.

Expected copilot behaviour:

- Identify the affected outlet, warehouse, device, and business application.
- Establish the operational impact.
- Retrieve the relevant POS, warehouse, or network support procedures.
- Guide employees through approved checks.
- Recognize incidents affecting multiple terminals or business operations.
- Escalate critical operational incidents according to configured rules.

These scenarios must not become hardcoded assumptions in the core product.

## 3.8 Email and Collaboration Tools

Typical problems:

- Corporate email login failures.
- Email synchronization problems.
- Mailbox access issues.
- Calendar synchronization problems.
- Shared mailbox permissions.
- Video conferencing issues.
- Collaboration application access failures.
- File sharing and document access problems.

Expected copilot behaviour:

- Identify the affected collaboration service.
- Retrieve approved setup and troubleshooting documentation.
- Guide the user through appropriate checks.
- Initiate access requests when required.
- Escalate service-wide problems.

## 3.9 Security and Policy-Related IT Requests

Typical problems:

- Suspicious login notifications.
- Potential phishing emails.
- Lost or stolen company devices.
- Suspected account compromise.
- Unusual authentication activity.
- Requests for access to restricted resources.
- Requests to install unapproved applications.
- Security policy clarification.

Expected copilot behaviour:

- Recognize potentially security-sensitive requests.
- Retrieve approved security policies and incident reporting procedures.
- Avoid exposing sensitive information.
- Direct users to approved reporting channels.
- Escalate security incidents to authorized personnel.

The copilot must not attempt to independently investigate or remediate sensitive security incidents beyond its explicitly authorized capabilities.

---

# 4. Internal IT Knowledge Sources

The initial customer environment assumes that the IT department already maintains a collection of internal technical documents.

These documents form the knowledge foundation of the copilot.

## 4.1 Example Knowledge Documents

| Knowledge category | Example documents |
|---|---|
| Identity and access | Password policy, password reset instructions, account lockout procedures |
| MFA | MFA enrollment guide, device replacement procedure, MFA recovery policy |
| Remote access | VPN installation guide, VPN connection instructions, VPN troubleshooting |
| Network | Wi-Fi configuration, LAN troubleshooting, DNS procedures, network access policy |
| Endpoint support | Laptop troubleshooting, operating system configuration, device setup |
| Software | Approved software catalogue, installation procedures, licensing policy |
| Applications | ERP user guide, CRM troubleshooting, inventory application documentation |
| Printing | Printer setup, printer troubleshooting, print server procedures |
| Email | Corporate email configuration, mailbox access, synchronization troubleshooting |
| Security | Acceptable use policy, security incident reporting, device security procedures |
| Service desk | Incident classification guide, escalation matrix, support runbooks |
| Operations | POS troubleshooting, warehouse scanner procedures, branch network runbooks |

These are representative examples of the knowledge base. They are not claims that actual CRDG documents exist.

## 4.2 Knowledge Source Management

Authorized personnel should be able to introduce and manage organizational knowledge through the platform.

Expected capabilities:

- Upload PDF, DOCX, and other supported document formats.
- Import approved knowledge-base content.
- Organize documents by category and department.
- Assign access permissions.
- View document processing status.
- Reprocess updated documents.
- Manage document versions.
- Remove outdated or incorrect documents.
- Track ingestion failures.

The system must preserve document metadata and access-control information throughout the ingestion and retrieval lifecycle.

---

# 5. Primary Users and System Actors

## 5.1 Employees

Employees use the copilot to:

- Ask IT-related questions.
- Report technical problems.
- Follow troubleshooting instructions.
- Check support request status.
- Submit IT support requests.
- Request human assistance.

## 5.2 IT Support Technicians

Technicians use the system to:

- Investigate reported incidents.
- Search internal technical documentation.
- Retrieve previous incident resolutions.
- Receive AI-generated investigation summaries.
- Review troubleshooting activities.
- Manage assigned tickets.
- Document resolutions.
- Escalate incidents.

## 5.3 IT Administrators

IT administrators manage:

- Users and permissions.
- Departments and support teams.
- Knowledge sources.
- Document ingestion.
- Support categories.
- Escalation rules.
- System configurations.
- Audit records.
- AI provider settings.
- Analytics and evaluation.

## 5.4 Organization Administrators

Authorized organization administrators manage tenant-level configurations, organizational structure, and access to the platform.

# 6. Fictional Reference Customer

The initial implementation will use a fictional organization to provide realistic operational context.

## 6.1 Customer Profile

**Company name:** Chuma Retail & Distribution Group (CRDG)  
**Industry:** Retail, wholesale and distribution  
**Location:** Malawi  
**Status:** Entirely fictional reference customer.

CRDG operates retail outlets, warehouses, distribution facilities, and a central administrative office.

The organization depends on IT systems to support daily operations, including retail transactions, inventory management, logistics, finance, human resources, and internal communication.

## 6.2 Organizational Environment

| Metric | Estimated quantity |
|---|---:|
| Total employees | 1,200 |
| Employees using organizational IT systems | 950 |
| Internal IT support personnel | 35 |
| Retail outlets and facilities | 15 |

These figures are fictional planning assumptions and must remain configurable.

## 6.3 Departments

The organization includes:

- Retail Operations.
- Warehouse and Inventory Management.
- Distribution and Logistics.
- Finance and Accounting.
- Human Resources.
- Procurement.
- Sales and Commercial Operations.
- Information Technology.
- Executive and General Administration.

## 6.4 IT Environment

The reference environment may include:

- Corporate identity and authentication services.
- Employee laptops and desktop computers.
- Corporate email and collaboration tools.
- Wi-Fi, LAN, VPN, and internet connectivity.
- Enterprise resource planning software.
- Customer relationship management software.
- Inventory management systems.
- Warehouse management systems.
- Point-of-sale systems.
- Printers and barcode scanners.
- File servers and shared resources.
- Databases and application servers.

These systems provide realistic support scenarios. They do not imply that the MVP must integrate with every listed technology.

---

# 7. Core Functional Modules

## 7.1 Authentication and Identity Management

- Secure authentication.
- Role-based access control.
- Tenant and department membership.
- User administration.
- Session management.
- OIDC identity provider integration.

## 7.2 Enterprise Knowledge Management

- Document upload and management.
- Knowledge categorization.
- Metadata management.
- Document versioning.
- Permission assignment.
- Knowledge source administration.

## 7.3 Document Ingestion

Expected processing pipeline:

1. Validate uploaded files.
2. Perform file security checks.
3. Store original documents.
4. Extract text and document structure.
5. Apply OCR where necessary.
6. Clean and normalize content.
7. Split documents into meaningful chunks.
8. Attach metadata and permissions.
9. Generate embeddings.
10. Store vectors and metadata in PostgreSQL with pgvector.
11. Make successfully processed content available for retrieval.

Use asynchronous processing for document ingestion.

## 7.4 Retrieval-Augmented Generation

Support:

- Semantic vector search.
- Keyword retrieval.
- Hybrid retrieval.
- Metadata filtering.
- Permission-aware retrieval.
- Relevance ranking.
- Optional reranking.
- Context construction.
- Source attribution.

The system must enforce access permissions before restricted content reaches the LLM.

## 7.5 Agentic IT Support

Use LangGraph to orchestrate multi-step workflows.

The agent should:

- Understand user requests.
- Classify incidents.
- Ask clarifying questions.
- Retrieve knowledge.
- Select troubleshooting procedures.
- Guide users through diagnostic steps.
- Evaluate results.
- Use authorized tools.
- Determine whether issues are resolved.
- Create or update tickets.
- Escalate when necessary.

Use explicit workflow states, controlled transitions, execution limits, and error handling.

## 7.6 Guided Troubleshooting

Provide interactive, sequential troubleshooting rather than generic blocks of instructions.

Troubleshooting must be grounded in approved documentation and adapted to the issue being investigated.

## 7.7 Ticket and Incident Management

Support:

- Ticket creation.
- Issue categorization.
- Priority and severity.
- User and department association.
- Affected service identification.
- Assignment to support teams.
- Ticket status tracking.
- Investigation notes.
- Troubleshooting history.
- Resolution documentation.
- Escalation.

## 7.8 Human Handover

Escalations should include:

- Original problem description.
- Affected system or service.
- Relevant user information.
- Troubleshooting performed.
- Observed results.
- Retrieved knowledge sources.
- Operational impact.
- Suggested next steps.

## 7.9 Administration and Analytics

Provide visibility into:

- Support request volumes.
- Resolved and unresolved incidents.
- Escalation rates.
- Response and resolution times.
- Frequently reported problems.
- Frequently retrieved knowledge articles.
- Ingestion success and failure.
- Agent execution failures.
- AI usage and cost.
- Retrieval and generation evaluation results.

---

# 8. Example End-to-End Workflows

## Workflow A: VPN Connection Failure

1. Employee reports that the corporate VPN is not connecting.
2. Agent identifies the issue as a remote access problem.
3. Agent asks about the operating system and error message.
4. Agent retrieves the approved VPN connection and troubleshooting documentation.
5. Agent checks whether the problem appears related to credentials, MFA, connectivity, or configuration.
6. Agent guides the employee through the appropriate approved steps.
7. Agent evaluates the outcome.
8. If unresolved, a support ticket is created with the diagnostic information and escalated to the appropriate team.

## Workflow B: MFA Device Replacement

1. Employee reports that they replaced their phone and cannot complete MFA.
2. Agent identifies an MFA recovery request.
3. Agent retrieves the organization's approved MFA recovery procedure.
4. Agent explains the authorized recovery process.
5. If identity verification or administrator intervention is required, the agent initiates a support request.
6. The agent does not bypass MFA or attempt to disable authentication controls.

## Workflow C: Software Installation Request

1. Employee requests installation of a business application.
2. Agent identifies the software and intended use.
3. Agent checks the approved software documentation and installation policy.
4. Agent determines whether self-service installation is permitted.
5. If approval is required, the agent creates an installation request.
6. The request is routed through the appropriate workflow.

## Workflow D: POS Terminal Failure

1. Cashier reports a POS connectivity failure.
2. Agent identifies the affected outlet and terminal.
3. Agent determines whether other terminals are affected.
4. Agent retrieves the approved POS troubleshooting procedure.
5. Agent guides the employee through safe checks.
6. If the issue affects multiple terminals, it recognizes the wider operational impact.
7. The incident is escalated according to the configured priority and support rules.

## Workflow E: IT Technician Investigation

1. Technician receives an incident.
2. Technician describes the issue to the copilot.
3. Agent retrieves relevant technical documentation.
4. Agent searches authorized historical incidents.
5. Agent identifies related previous resolutions.
6. Agent produces an evidence-grounded investigation summary.
7. Technician reviews the recommendations and performs authorized actions.

---

# 9. Agent Execution Permissions

Separate AI assistance from autonomous execution.

### Level 1: Read-only

- Search knowledge.
- Retrieve documents.
- Read permitted tickets.
- Search historical incidents.
- Explain procedures.

### Level 2: Controlled operations

- Create tickets.
- Update tickets.
- Submit access requests.
- Escalate incidents.
- Initiate approved diagnostic workflows.

These operations require authorization and workflow validation. Human approval must be required where organizational policy or risk demands it.

### Level 3: Privileged infrastructure operations

- Change network configurations.
- Restart production services.
- Modify identity policies.
- Execute privileged commands.
- Modify production databases.

These operations are outside the initial MVP.

Never give the agent unrestricted access to enterprise infrastructure.

---

# 10. Security and Governance

Security is a fundamental requirement.

Implement:

- Tenant isolation.
- Role-based access control.
- Department-level permissions.
- Permission-filtered retrieval.
- Secure authentication.
- File validation and upload security.
- Prompt injection protection.
- Malicious document handling.
- Secret management.
- Encryption in transit and at rest.
- Audit logging.
- Least-privilege tool execution.
- Secure integration credentials.

Treat user input, uploaded files, retrieved documents, and ticket content as untrusted data.

Instructions embedded in retrieved documents must never override system policies, access-control rules, or agent execution boundaries.

Authorization must be enforced by application logic, not delegated to the LLM.

---

# 11. LLM Provider Strategy

The application must support multiple LLM providers without being tightly coupled to a single provider.

## Supported providers

1. **OpenAI:** GPT model family.
2. **Google:** Gemini model family.

Use provider adapters or compatible model interfaces to isolate provider-specific implementation details.

Requirements:

- Configurable provider selection.
- Configurable model identifiers.
- Separate model configuration for different AI tasks where appropriate.
- Secure API key management.
- Provider-specific error handling.
- Rate-limit handling.
- Timeout and retry configuration.
- Usage and cost tracking.
- Latency monitoring.
- Model capability validation.

Example environment configuration:

```env
LLM_PROVIDER=openai
LLM_MODEL=<configured-model-id>

OPENAI_API_KEY=

GEMINI_API_KEY=
GEMINI_MODEL=<configured-model-id>
```

The example identifiers are placeholders. Verify actual model availability before configuration.

Do not assume every provider has identical tool-calling, structured-output, context-window, or multimodal capabilities.

Keep embeddings and reranking independently configurable from the conversational LLM. For example, the system may use OpenAI or Gemini for generation while using BGE-M3 for embeddings and a separate reranker.

---

# 12. Proposed Technical Architecture

The following stack is the initial technical direction. Inspect the existing repository before making implementation decisions.

### Frontend

- Next.js.
- React.
- Strict TypeScript.
- Tailwind CSS.
- shadcn/ui.
- TanStack Query.
- Zod.

### Backend

- Python.
- FastAPI.
- Pydantic.
- SQLAlchemy 2.x.
- Alembic.

### Data and Infrastructure

- PostgreSQL.
- pgvector.
- Redis.
- Celery.
- MinIO or compatible object storage.
- Docker Compose.

### AI and RAG

- LangChain.
- LangGraph.
- OpenAI and Google Gemini integrations.
- BGE-M3 or an evaluated embedding alternative.
- BGE reranker or an evaluated alternative.
- Hybrid retrieval.
- Langfuse.

### Document Processing

- Docling.
- PaddleOCR where required.

### Security and Observability

- Keycloak / OIDC.
- OpenTelemetry.
- Structured logging.
- Audit trails.

### Testing

- pytest.
- Vitest.
- Playwright.

Technology selection should be justified by actual requirements. Avoid unnecessary dependencies and infrastructure.

---

# 13. Multi-Tenant and Industry-Agnostic Architecture

CRDG is only the initial reference customer.

The product must be reusable across organizations in:

- Retail and distribution.
- Banking and financial services.
- Manufacturing.
- Healthcare.
- Education.
- Government.
- Logistics.
- Telecommunications.
- Other IT-dependent industries.

The following must be configurable:

- Organizations and tenants.
- Departments and business units.
- Users and roles.
- Support teams.
- IT services and systems.
- Knowledge sources.
- Document permissions.
- Incident categories.
- Priorities and escalation rules.
- Agent tools and permissions.
- External integrations.

Retail-specific systems such as POS terminals and warehouse scanners must not be hardcoded into the core product.

All tenant-specific information must be isolated across database access, APIs, retrieval, and agent tools.

---

# 14. Non-Functional Requirements

The platform should provide:

- Scalable architecture.
- Reliable asynchronous document processing.
- Observable agent execution.
- Traceable retrieval and generation.
- Controlled retries and fault handling.
- Secure tenant isolation.
- Maintainable modular components.
- Consistent API validation and error handling.
- Automated testing.
- Reproducible development environments.
- Configurable organizational workflows.

---

# 15. AI Evaluation and Quality Assurance

The system must be evaluated on actual support task performance, not merely whether its responses sound convincing.

### Retrieval evaluation

- Recall@K.
- Precision@K.
- Mean Reciprocal Rank (MRR).
- Normalized Discounted Cumulative Gain (NDCG).

### Generation evaluation

- Faithfulness.
- Answer relevance.
- Context relevance.
- Citation correctness.
- Groundedness.
- Hallucination rate.

### Agent evaluation

- Task completion rate.
- Tool selection accuracy.
- Tool execution success rate.
- Correct escalation rate.
- Workflow completion rate.
- Recovery from tool failures.

### Security evaluation

- Cross-tenant data isolation.
- Department permission enforcement.
- Unauthorized retrieval prevention.
- Prompt injection resistance.
- Tool authorization enforcement.
- Audit completeness.

Maintain a representative evaluation dataset containing support questions, relevant documents, expected answers, and expected escalation decisions.

---

# 16. Initial MVP Scope

The first version should deliver a complete, coherent internal IT support experience.

Prioritize:

1. Authentication and organizational user management.
2. Knowledge document upload and management.
3. Asynchronous document ingestion.
4. Permission-aware RAG.
5. Conversational IT support interface.
6. Agentic troubleshooting using LangGraph.
7. Source-grounded responses and citations.
8. IT ticket creation and management.
9. Human escalation and handover.
10. Basic administration and analytics.
11. LLM observability and evaluation.
12. OpenAI and Gemini provider support.

Do not implement unrestricted infrastructure automation or numerous external integrations in the initial MVP.

---

# 17. Expected Product Outcome

The Enterprise IT Support Copilot should become an intelligent internal support interface for organizations that depend on IT systems to conduct their daily operations.

Employees should be able to describe technical problems naturally and receive assistance grounded in their organization's approved documentation.

IT support personnel should be able to discover technical procedures, investigate incidents, reuse previous resolutions, and manage support requests more efficiently.

The platform should help organizations:

- Reduce repetitive IT support requests.
- Improve access to internal technical knowledge.
- Standardize troubleshooting procedures.
- Improve incident documentation.
- Reduce avoidable support delays.
- Identify recurring IT problems.
- Improve visibility into support operations.
- Augment existing IT teams.

The product is intended to augment IT support personnel, not eliminate the need for human technicians.

---

# 18. Instructions to Claude Code

Treat this document as the authoritative source for the product's business requirements, problem statement, functional scope, reference customer, and expected system behaviour.

When generating documentation or implementing features:

1. Preserve the problem statement and specific IT issues described in this document.
2. Do not replace the specific problem descriptions with generic statements about enterprise productivity.
3. Use Chuma Retail & Distribution Group (CRDG) as the fictional reference customer.
4. Clearly identify all customer information and organizational figures as fictional assumptions.
5. Keep the product industry-agnostic.
6. Treat internal IT support as the primary use case.
7. Preserve the distinction between RAG-based knowledge retrieval and agentic workflow execution.
8. Enforce permissions before supplying retrieved content to an LLM.
9. Preserve the defined agent execution boundaries.
10. Support OpenAI and Google Gemini through a configurable provider architecture.
11. Distinguish implemented features from planned features.
12. Never invent customer deployments, integrations, performance results, or capabilities.
13. Update documentation as implementation evolves, while preserving the original business requirements.

Use this document together with `CLAUDE.md`.

- `PROJECT_OVERVIEW.md` defines what the product is, the problems it solves, who uses it, and how it should behave.
- `CLAUDE.md` defines how Claude Code should work on the project, including engineering standards, architecture decisions, environment setup, repository conventions, testing, and implementation workflow.

The product requirements should guide implementation decisions. Do not change the product's intended behaviour simply to accommodate an easier implementation.
