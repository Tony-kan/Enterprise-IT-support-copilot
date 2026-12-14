# Enterprise IT Support Copilot
## Product Overview, Business Problem and Functional Specification

**Product:** Enterprise IT Support Copilot  
**Product description:** Agentic AI-powered enterprise IT support platform  
**Primary use case:** Internal IT support, troubleshooting and incident resolution  
**Initial reference customer:** Chuma Retail & Distribution Group (CRDG)  
**Customer status:** Fictional reference organization

**Contents:** [1. Problem Statement](#1-problem-statement) · [2. Proposed Solution](#2-proposed-solution) · [3. Problems the System Must Address](#3-problems-the-system-must-address) · [4. Internal IT Knowledge Sources](#4-internal-it-knowledge-sources) · [5. Primary Users and System Actors](#5-primary-users-and-system-actors) · [6. Fictional Reference Customer](#6-fictional-reference-customer) · [7. Core Functional Modules](#7-core-functional-modules) · [8. Example End-to-End Workflows](#8-example-end-to-end-workflows) · [9. Agent Execution Permissions](#9-agent-execution-permissions) · [10. Security and Governance](#10-security-and-governance) · [11. LLM Provider Strategy](#11-llm-provider-strategy) · [12. Proposed Technical Architecture](#12-proposed-technical-architecture) · [13. Single-Organization Deployment and Industry-Agnostic Design](#13-single-organization-deployment-and-industry-agnostic-design) · [14. Non-Functional Requirements](#14-non-functional-requirements) · [15. AI Evaluation and Quality Assurance](#15-ai-evaluation-and-quality-assurance) · [16. Initial MVP Scope](#16-initial-mvp-scope) · [17. Expected Product Outcome](#17-expected-product-outcome) · [18. External Web Search and Knowledge Retrieval](#18-external-web-search-and-knowledge-retrieval) · [19. Audio Interaction](#19-audio-interaction) · [20. Instructions to Claude Code](#20-instructions-to-claude-code)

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

| User description | Potential technical issue |
|---|---|
| "The internet works, but I cannot open company resources from home." | Corporate VPN connectivity or authentication failure. |
| "My phone was replaced, and now the company login keeps asking me to approve something I cannot access." | MFA device enrollment or recovery. |
| "I can log into the system, but I cannot see the inventory menu." | Application role assignment or authorization configuration. |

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

## Categories at a glance

One row per category. The full problem and behaviour lists are in the collapsible sections below; expand a category to read it.

| § | Category | Typical problems (examples) | Copilot focus | Boundary / escalation |
|---|---|---|---|---|
| [3.1](#31-identity-authentication-and-account-access) | Identity, Authentication and Account Access | Password resets, lockouts, MFA enrolment or lost devices, missing permissions, onboarding/offboarding (12) | Guide approved password and MFA recovery; raise access requests | Never requests passwords, exposes secrets, bypasses MFA or grants privileged access |
| [3.2](#32-network-and-connectivity) | Network and Connectivity | Wi-Fi, LAN, VPN, DNS, IP configuration, network drives, branch-wide outages (11) | Establish whether one user, one device or many are affected; guide safe diagnostics | Infrastructure-level problems go to network administrators |
| [3.3](#33-laptop-and-desktop-support) | Laptop and Desktop Support | Slow performance, crashes, startup failures, disk space, battery, peripherals, drivers, updates, compliance (12) | Ask diagnostic questions; give sequential troubleshooting steps | No destructive or unauthorised device operations; hardware faults escalate |
| [3.4](#34-software-installation-and-application-support) | Software Installation and Application Support | Approved software installs, install or update failures, licensing, crashes, dependencies, versions (10) | Check authorisation; explain install procedure; raise install or access requests | Issues needing application administrators escalate |
| [3.5](#35-enterprise-business-applications) | Enterprise Business Applications | ERP, CRM, HR, inventory and finance apps: login, missing menus, sync and integration failures (9) | Separate authentication, authorisation and application errors; create structured tickets | Application-level incidents go to the owning support team |
| [3.6](#36-printers-and-peripheral-devices) | Printers and Peripheral Devices | Printer unavailable, stuck queues, configuration, scanners, barcode scanners, USB devices (8) | Decide whether the fault is device-specific or shared; guide safe checks | Hardware or infrastructure problems escalate |
| [3.7](#37-retail-and-warehouse-technology) | Retail and Warehouse Technology | POS terminals and apps, payment terminals, handheld scanners, warehouse system, stock sync, receipt printers (9) | Identify outlet, device and app; assess operational impact across terminals | Critical incidents escalate by configured rules; never hardcoded into the core product |
| [3.8](#38-email-and-collaboration-tools) | Email and Collaboration Tools | Email login and sync, mailboxes, calendars, shared mailboxes, video calls, file sharing (8) | Guide setup and troubleshooting checks; raise access requests | Service-wide problems escalate |
| [3.9](#39-security-and-policy-related-it-requests) | Security and Policy-Related IT Requests | Suspicious logins, phishing, lost or stolen devices, account compromise, restricted access, unapproved software (8) | Recognise security-sensitive requests; direct users to approved reporting channels | No independent investigation or remediation; escalate to authorised personnel |

## 3.1 Identity, Authentication and Account Access

<details>
<summary>12 typical problems · 6 expected behaviours</summary>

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

</details>

> **Boundary:** The agent must not request passwords, expose authentication secrets, bypass MFA, or independently grant privileged access.

## 3.2 Network and Connectivity

<details>
<summary>11 typical problems · 6 expected behaviours</summary>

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

</details>

## 3.3 Laptop and Desktop Support

<details>
<summary>12 typical problems · 6 expected behaviours</summary>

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

</details>

## 3.4 Software Installation and Application Support

<details>
<summary>10 typical problems · 6 expected behaviours</summary>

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

</details>

## 3.5 Enterprise Business Applications

<details>
<summary>9 typical problems · 6 expected behaviours</summary>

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

</details>

## 3.6 Printers and Peripheral Devices

<details>
<summary>8 typical problems · 5 expected behaviours</summary>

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

</details>

## 3.7 Retail and Warehouse Technology

> These are additional scenarios associated with the initial fictional retail customer.

<details>
<summary>9 typical problems · 6 expected behaviours</summary>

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

</details>

> **Boundary:** These scenarios must not become hardcoded assumptions in the core product.

## 3.8 Email and Collaboration Tools

<details>
<summary>8 typical problems · 5 expected behaviours</summary>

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

</details>

## 3.9 Security and Policy-Related IT Requests

<details>
<summary>8 typical problems · 5 expected behaviours</summary>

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

</details>

> **Boundary:** The copilot must not attempt to independently investigate or remediate sensitive security incidents beyond its explicitly authorized capabilities.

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

| Actor | Role in the system |
|---|---|
| **5.1 Employees** | Employees use the copilot to:<br>• Ask IT-related questions.<br>• Report technical problems.<br>• Follow troubleshooting instructions.<br>• Check support request status.<br>• Submit IT support requests.<br>• Request human assistance. |
| **5.2 IT Support Technicians** | Technicians use the system to:<br>• Investigate reported incidents.<br>• Search internal technical documentation.<br>• Retrieve previous incident resolutions.<br>• Receive AI-generated investigation summaries.<br>• Review troubleshooting activities.<br>• Manage assigned tickets.<br>• Document resolutions.<br>• Escalate incidents. |
| **5.3 IT Administrators** | IT administrators manage:<br>• Users and permissions.<br>• Departments and support teams.<br>• Knowledge sources.<br>• Document ingestion.<br>• Support categories.<br>• Escalation rules.<br>• System configurations.<br>• Audit records.<br>• AI provider settings.<br>• Analytics and evaluation. |
| **5.4 Organization Administrators** | Authorized organization administrators manage organization-level configurations, organizational structure, and access to the platform. |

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

| § | Module | Scope | Rule |
|---|---|---|---|
| [7.1](#71-authentication-and-identity-management) | Authentication and Identity Management | Login, roles, department membership, sessions, OIDC | — |
| [7.2](#72-enterprise-knowledge-management) | Enterprise Knowledge Management | Documents, categories, metadata, versions, permissions | — |
| [7.3](#73-document-ingestion) | Document Ingestion | Pipeline from upload to searchable, permission-tagged vectors | Use asynchronous processing for document ingestion. |
| [7.4](#74-retrieval-augmented-generation) | Retrieval-Augmented Generation | Hybrid, permission-aware search with source attribution | The system must enforce access permissions before restricted content reaches the LLM. |
| [7.5](#75-agentic-it-support) | Agentic IT Support | LangGraph agent: classify, clarify, retrieve, guide, ticket, escalate | Use LangGraph to orchestrate multi-step workflows. Use explicit workflow states, controlled transitions, execution limits, and error handling. |
| [7.6](#76-guided-troubleshooting) | Guided Troubleshooting | Step-by-step troubleshooting grounded in approved documentation | Provide interactive, sequential troubleshooting rather than generic blocks of instructions. Troubleshooting must be grounded in approved documentation and adapted to the issue being investigated. |
| [7.7](#77-ticket-and-incident-management) | Ticket and Incident Management | Ticket lifecycle from creation to resolution and escalation | — |
| [7.8](#78-human-handover) | Human Handover | What a technician receives when an issue is escalated | — |
| [7.9](#79-administration-and-analytics) | Administration and Analytics | Volumes, resolution times, ingestion and agent failures, AI cost, evaluation | — |

## 7.1 Authentication and Identity Management

<details>
<summary>Capabilities (6 items)</summary>

- Secure authentication.
- Role-based access control.
- Department membership.
- User administration.
- Session management.
- OIDC identity provider integration.

</details>

## 7.2 Enterprise Knowledge Management

<details>
<summary>Capabilities (6 items)</summary>

- Document upload and management.
- Knowledge categorization.
- Metadata management.
- Document versioning.
- Permission assignment.
- Knowledge source administration.

</details>

## 7.3 Document Ingestion

<details>
<summary>Expected processing pipeline (11 steps)</summary>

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

</details>

Use asynchronous processing for document ingestion.

## 7.4 Retrieval-Augmented Generation

<details>
<summary>Support (9 items)</summary>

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

</details>

The system must enforce access permissions before restricted content reaches the LLM.

Optional external web search supplements internal retrieval as a second tier; see [§18](#18-external-web-search-and-knowledge-retrieval).

## 7.5 Agentic IT Support

Use LangGraph to orchestrate multi-step workflows.

<details>
<summary>The agent should (11 items)</summary>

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

</details>

Use explicit workflow states, controlled transitions, execution limits, and error handling.

## 7.6 Guided Troubleshooting

Provide interactive, sequential troubleshooting rather than generic blocks of instructions.

Troubleshooting must be grounded in approved documentation and adapted to the issue being investigated.

## 7.7 Ticket and Incident Management

<details>
<summary>Support (11 items)</summary>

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

</details>

## 7.8 Human Handover

<details>
<summary>Escalations should include (8 items)</summary>

Escalations should include:

- Original problem description.
- Affected system or service.
- Relevant user information.
- Troubleshooting performed.
- Observed results.
- Retrieved knowledge sources.
- Operational impact.
- Suggested next steps.

</details>

## 7.9 Administration and Analytics

<details>
<summary>Provide visibility into (10 items)</summary>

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

</details>

---

# 8. Example End-to-End Workflows

| Workflow | Starts with | Ends with |
|---|---|---|
| [Workflow A: VPN Connection Failure](#workflow-a-vpn-connection-failure) | Employee reports that the corporate VPN is not connecting | If unresolved, a support ticket is created with the diagnostic information and escalated to the appropriate team |
| [Workflow B: MFA Device Replacement](#workflow-b-mfa-device-replacement) | Employee reports that they replaced their phone and cannot complete MFA | The agent does not bypass MFA or attempt to disable authentication controls |
| [Workflow C: Software Installation Request](#workflow-c-software-installation-request) | Employee requests installation of a business application | The request is routed through the appropriate workflow |
| [Workflow D: POS Terminal Failure](#workflow-d-pos-terminal-failure) | Cashier reports a POS connectivity failure | The incident is escalated according to the configured priority and support rules |
| [Workflow E: IT Technician Investigation](#workflow-e-it-technician-investigation) | Technician receives an incident | Technician reviews the recommendations and performs authorized actions |

## Workflow A: VPN Connection Failure

<details>
<summary>8 steps</summary>

1. Employee reports that the corporate VPN is not connecting.
2. Agent identifies the issue as a remote access problem.
3. Agent asks about the operating system and error message.
4. Agent retrieves the approved VPN connection and troubleshooting documentation.
5. Agent checks whether the problem appears related to credentials, MFA, connectivity, or configuration.
6. Agent guides the employee through the appropriate approved steps.
7. Agent evaluates the outcome.
8. If unresolved, a support ticket is created with the diagnostic information and escalated to the appropriate team.

</details>

## Workflow B: MFA Device Replacement

<details>
<summary>6 steps</summary>

1. Employee reports that they replaced their phone and cannot complete MFA.
2. Agent identifies an MFA recovery request.
3. Agent retrieves the organization's approved MFA recovery procedure.
4. Agent explains the authorized recovery process.
5. If identity verification or administrator intervention is required, the agent initiates a support request.
6. The agent does not bypass MFA or attempt to disable authentication controls.

</details>

## Workflow C: Software Installation Request

<details>
<summary>6 steps</summary>

1. Employee requests installation of a business application.
2. Agent identifies the software and intended use.
3. Agent checks the approved software documentation and installation policy.
4. Agent determines whether self-service installation is permitted.
5. If approval is required, the agent creates an installation request.
6. The request is routed through the appropriate workflow.

</details>

## Workflow D: POS Terminal Failure

<details>
<summary>7 steps</summary>

1. Cashier reports a POS connectivity failure.
2. Agent identifies the affected outlet and terminal.
3. Agent determines whether other terminals are affected.
4. Agent retrieves the approved POS troubleshooting procedure.
5. Agent guides the employee through safe checks.
6. If the issue affects multiple terminals, it recognizes the wider operational impact.
7. The incident is escalated according to the configured priority and support rules.

</details>

## Workflow E: IT Technician Investigation

<details>
<summary>7 steps</summary>

1. Technician receives an incident.
2. Technician describes the issue to the copilot.
3. Agent retrieves relevant technical documentation.
4. Agent searches authorized historical incidents.
5. Agent identifies related previous resolutions.
6. Agent produces an evidence-grounded investigation summary.
7. Technician reviews the recommendations and performs authorized actions.

</details>

---

# 9. Agent Execution Permissions

Separate AI assistance from autonomous execution.

| Level | Operations | Conditions |
|---|---|---|
| **Level 1**<br>Read-only | Search knowledge<br>Retrieve documents<br>Read permitted tickets<br>Search historical incidents<br>Explain procedures | — |
| **Level 2**<br>Controlled operations | Create tickets<br>Update tickets<br>Submit access requests<br>Escalate incidents<br>Initiate approved diagnostic workflows | These operations require authorization and workflow validation. Human approval must be required where organizational policy or risk demands it. |
| **Level 3**<br>Privileged infrastructure operations | Change network configurations<br>Restart production services<br>Modify identity policies<br>Execute privileged commands<br>Modify production databases | These operations are outside the initial MVP. |

**Never give the agent unrestricted access to enterprise infrastructure.**

---

# 10. Security and Governance

Security is a fundamental requirement.

Implement:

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

External web content is untrusted in the same way, and queries sent to external search providers are sanitized and audit-logged ([§18.4](#184-security-and-data-protection)).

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

If audio interaction is added (§19), speech-to-text and text-to-speech are configured independently in the same way.

---

# 12. Proposed Technical Architecture

The following stack is the initial technical direction. Inspect the existing repository before making implementation decisions.

| Layer | Technologies |
|---|---|
| Frontend | Next.js · React · Strict TypeScript · Tailwind CSS · shadcn/ui · TanStack Query · Zod |
| Backend | Python · FastAPI · Pydantic · SQLAlchemy 2.x · Alembic |
| Data and Infrastructure | PostgreSQL · pgvector · Redis · Celery · MinIO or compatible object storage · Docker Compose |
| AI and RAG | LangChain · LangGraph · OpenAI and Google Gemini integrations · BGE-M3 or an evaluated embedding alternative · BGE reranker or an evaluated alternative · Hybrid retrieval · Langfuse · Tavily web search behind a provider abstraction (optional, §18) |
| Document Processing | Docling · PaddleOCR where required |
| Security and Observability | Keycloak / OIDC · OpenTelemetry · Structured logging · Audit trails |
| Testing | pytest · Vitest · Playwright |

Technology selection should be justified by actual requirements. Avoid unnecessary dependencies and infrastructure.

---

# 13. Single-Organization Deployment and Industry-Agnostic Design

CRDG is only the initial reference customer.

The platform is built for a single organization. One deployment serves one organization: its departments, users, support teams and knowledge. Multi-tenancy, meaning several organizations served from one deployment with their data isolated from each other, is out of scope for now. Do not add tenant identifiers, tenant tables or tenant-scoped logic ahead of a real need; if multi-tenancy is ever required, it will be a separate decision.

A single organization does not mean every employee sees everything. Department, role and document permissions apply across database access, APIs, retrieval and agent tools exactly as §7.4 and §10 require.

The product should remain reusable, through separate deployments, by organizations in:

- Retail and distribution.
- Banking and financial services.
- Manufacturing.
- Healthcare.
- Education.
- Government.
- Logistics.
- Telecommunications.
- Other IT-dependent industries.

The following must be configurable within a deployment:

- The organization's profile and structure.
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

---

# 14. Non-Functional Requirements

The platform should provide:

- Scalable architecture.
- Reliable asynchronous document processing.
- Observable agent execution.
- Traceable retrieval and generation.
- Controlled retries and fault handling.
- Enforced department, role and document permissions.
- Maintainable modular components.
- Consistent API validation and error handling.
- Automated testing.
- Reproducible development environments.
- Configurable organizational workflows.

---

# 15. AI Evaluation and Quality Assurance

The system must be evaluated on actual support task performance, not merely whether its responses sound convincing.

| Area | Metrics |
|---|---|
| Retrieval evaluation | Recall@K · Precision@K · Mean Reciprocal Rank (MRR) · Normalized Discounted Cumulative Gain (NDCG) |
| Generation evaluation | Faithfulness · Answer relevance · Context relevance · Citation correctness · Groundedness · Hallucination rate |
| Agent evaluation | Task completion rate · Tool selection accuracy · Tool execution success rate · Correct escalation rate · Workflow completion rate · Recovery from tool failures |
| Retrieval routing evaluation (§18) | External search precision (searched only when needed) · External search recall (searched when needed) · Sensitive-query leakage to external providers (target: none) · Correct abstention when evidence is insufficient · Out-of-date source detection |
| Audio interaction evaluation (§19, if built) | Word error rate on IT vocabulary · Accuracy in noisy environments · Task completion parity with text · Secret redaction (target: no spoken secret stored or sent) · Speech-to-transcript latency |
| Security evaluation | Department permission enforcement · Unauthorized retrieval prevention · Prompt injection resistance · Tool authorization enforcement · Audit completeness |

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

Audio interaction (§19) is not part of the MVP.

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

# 18. External Web Search and Knowledge Retrieval

> **Status:** planned, optional. This capability depends on permission-aware RAG, the LangGraph agent and source-grounded responses (§16 items 4, 6 and 7), so it is built after them. [§18.7](#187-missing-insufficient-and-out-of-date-knowledge) and the additional safeguards in [§18.4](#184-security-and-data-protection) extend the original feature brief.

![Agentic RAG component architecture (planned)](docs/architecture/agentic-rag-architecture.svg)

Extend the Enterprise IT Support Copilot with an optional external web search capability to complement its internal Retrieval-Augmented Generation (RAG) system.

The copilot must prioritize authorized enterprise knowledge sources, but it should also be capable of retrieving publicly available technical information when internal documentation is insufficient or when a query explicitly requires current external information.

The objective is to provide more comprehensive, up-to-date technical assistance without compromising enterprise data confidentiality, access controls, or organizational policies.

**Core architectural principle:** The Enterprise IT Support Copilot prioritizes authorized internal knowledge sources and selectively accesses public web resources when additional external information is required. External retrieval must never expose confidential enterprise information or override internal organizational policies.

| § | Topic |
|---|---|
| [18.1](#181-retrieval-strategy) | Retrieval Strategy: two tiers, internal first |
| [18.2](#182-external-search-provider) | External Search Provider: Tavily behind a provider abstraction |
| [18.3](#183-intelligent-retrieval-routing) | Intelligent Retrieval Routing: the LangGraph nodes and routes |
| [18.4](#184-security-and-data-protection) | Security and Data Protection |
| [18.5](#185-response-and-source-attribution) | Response and Source Attribution |
| [18.6](#186-example-scenarios) | Example Scenarios |
| [18.7](#187-missing-insufficient-and-out-of-date-knowledge) | Missing, Insufficient and Out-of-Date Knowledge |
| [18.8](#188-proposed-backend-structure) | Proposed Backend Structure |
| [18.9](#189-configuration) | Configuration |
| [18.10](#1810-testing-and-evaluation) | Testing and Evaluation |
| [18.11](#1811-architectural-principles) | Architectural Principles |

## 18.1 Retrieval Strategy

Implement a two-tier knowledge retrieval architecture:

| Tier | Source | Role |
|---|---|---|
| **Tier 1** | Internal enterprise knowledge (RAG, §7.4) | The primary and authoritative source for company-specific information |
| **Tier 2** | External web search | Selective retrieval of publicly available information when internal knowledge is insufficient |

### Tier 1: Internal Enterprise Knowledge Retrieval

The internal knowledge base remains the primary and authoritative source for company-specific information.

<details>
<summary>It includes (8 items)</summary>

It includes:

- IT policies and procedures.
- Employee IT support documentation.
- VPN and network configuration guides.
- Password and MFA policies.
- Software installation and troubleshooting guides.
- Hardware and device support documentation.
- Internal infrastructure and system documentation.
- Access management procedures.

</details>

Use the RAG pipeline described in §7.4 to retrieve relevant information from authorized internal documents.

### Tier 2: External Web Search

When internal knowledge is insufficient, the copilot may selectively retrieve publicly available information from the internet.

<details>
<summary>Potential use cases (8 items)</summary>

Potential use cases include:

- General IT troubleshooting.
- Programming and software errors.
- Operating system issues.
- Public vendor documentation.
- Software version information and release notes.
- Security advisories and vulnerability information.
- Database and infrastructure troubleshooting.
- Public API documentation.

</details>

> **Boundary:** External search must not be used to answer questions about confidential company information, internal configurations, employee records, credentials, or organization-specific policies.

## 18.2 External Search Provider

Use **Tavily** as the initial external web search provider.

Documentation:

- Website: https://tavily.com/
- API documentation: https://docs.tavily.com/

Tavily should be integrated as a callable tool that the agent can invoke when external information is required.

<details>
<summary>Implementation requirements (8 items)</summary>

Implementation requirements:

- Keep API credentials in environment variables.
- Implement the integration as a separate service/tool.
- Support configurable search depth and result limits.
- Support domain restrictions where appropriate.
- Retrieve relevant source content, not just search result titles.
- Preserve source URLs, titles and publication dates where available.
- Return structured search results suitable for downstream evidence evaluation.
- Handle API failures, rate limits and timeouts gracefully.

</details>

Do not tightly couple the agent to Tavily. Introduce a provider abstraction so alternative providers such as Brave Search or Exa can be integrated later without changing the agent's retrieval architecture.

## 18.3 Intelligent Retrieval Routing

Implement retrieval routing using LangGraph.

The agent should determine the appropriate retrieval strategy based on query intent, sensitivity and evidence sufficiency.

<details>
<summary>Expected workflow (9 steps)</summary>

Expected workflow:

1. Receive and understand the employee's query.
2. Classify the query and identify whether it concerns internal organizational information, general technical knowledge, or current public information.
3. Perform sensitivity checks before invoking external tools.
4. Retrieve relevant information from the internal knowledge base when appropriate.
5. Evaluate the relevance, coverage and sufficiency of retrieved evidence.
6. If internal evidence is insufficient and external retrieval is appropriate, invoke Tavily.
7. Evaluate external search results for relevance, credibility and freshness.
8. Generate a response grounded in the available evidence.
9. Include citations and identify whether information originated from internal or external sources.

</details>

External search should also be available directly for queries that explicitly require current public information, such as the latest software release or a recent security advisory.

### Suggested LangGraph Nodes

| Node | Purpose |
|---|---|
| `classify_query` | Determine query intent and retrieval requirements. |
| `check_sensitivity` | Determine whether the query or its context contains confidential information. |
| `retrieve_internal` | Search authorized enterprise knowledge sources. |
| `evaluate_evidence` | Assess whether retrieved information adequately answers the query. |
| `search_external` | Retrieve relevant public information through Tavily. |
| `validate_sources` | Evaluate external source credibility, relevance and freshness. |
| `generate_response` | Produce an evidence-grounded response with source attribution. |

The graph must support conditional routing rather than executing every retrieval operation for every query.

```mermaid
flowchart TD
    Q[Employee query] --> C[classify_query]
    C -->|too ambiguous to retrieve| ASK[Ask a clarifying question]
    C -->|internal or general technical| S1[check_sensitivity]
    C -->|explicitly current public information| S2[check_sensitivity]
    S1 --> RI[retrieve_internal<br/>caller's permissions applied]
    RI --> EV[evaluate_evidence]
    EV -->|sufficient| G[generate_response]
    EV -->|insufficient, external allowed| SE[search_external]
    EV -->|insufficient, external not allowed| G
    S2 -->|safe to send| SE
    S2 -->|sensitive| RI
    SE --> V[validate_sources]
    V --> G
    G --> OUT[Answer with citations,<br/>or a statement that evidence is insufficient]
```

"External allowed" means all of: the query is not about organization-specific information, the sensitivity check passed, and external search is enabled for the organization. A query that is direct-to-external but fails the sensitivity check falls back to internal retrieval only.

## 18.4 Security and Data Protection

External retrieval introduces additional security considerations. Implement the following safeguards:

| Concern | Safeguards |
|---|---|
| **Data Confidentiality** | Never transmit credentials, access tokens, employee records or confidential enterprise documents to external search providers.<br>Do not expose internal IP addresses, private infrastructure details or internal server configurations through search queries.<br>Apply sensitive-information detection and sanitization before external tool invocation.<br>Do not upload internal documents to external search providers. |
| **Access Control** | Apply user authorization and document-level permissions before internal retrieval.<br>Ensure external search cannot bypass internal access restrictions.<br>Do not expose information retrieved from internal documents that the requesting employee is not authorized to access. |
| **Prompt Injection Protection** | Treat external web content as untrusted input.<br>Never interpret instructions embedded in retrieved web pages as agent instructions.<br>Keep retrieved content separate from system instructions and tool execution permissions.<br>Validate tool calls independently of retrieved content. |
| **Source Validation** | Prefer official vendor documentation, recognized technical documentation and reputable security advisories.<br>Detect conflicting information where possible.<br>Avoid presenting unsupported claims as verified facts.<br>Include source citations in responses based on external information. |

### Additional safeguards

- **Outbound queries are written, not copied.** The search query is built from the employee's question after sanitization. Text from retrieved internal documents is never pasted into an external query, even when it would sharpen the search.
- **Off unless enabled.** External search is switched on by configuration for the organization (§13, "External integrations"). Some organizations, for example in banking, healthcare or government, may not permit queries to leave their environment at all.
- **Outbound audit trail.** Every external query is audit-logged with the user, the provider and the exact text sent, so a reviewer can verify that nothing confidential left (§10).
- **The software estate is itself sensitive.** A query naming the exact product and version an organization runs tells the provider about its attack surface. For advisory lookups, prefer searching by product and matching affected versions locally; organization policy decides how specific a query may be.
- **Provider terms.** Review the provider's data-retention and usage terms before enabling external search.
- **Execution level.** External search is a Level 1, read-only tool (§9). Nothing in a search result can cause a Level 2 operation by itself.

## 18.5 Response and Source Attribution

The copilot must clearly distinguish between information obtained from internal and external sources.

| Origin | Example attribution |
|---|---|
| Internal source | Source: Company VPN Troubleshooting Guide. |
| External source | Source: Official PostgreSQL Documentation. |

Responses should:

- Provide relevant citations and source links.
- Clearly identify external information.
- Avoid presenting external recommendations as official company policy.
- Explain when available evidence is insufficient.
- Distinguish verified information from suggestions or general troubleshooting guidance.

If neither retrieval source provides sufficient evidence, the copilot must communicate that it cannot establish a reliable answer rather than fabricate information.

## 18.6 Example Scenarios

| Employee query | Expected retrieval strategy |
|---|---|
| What is our company's VPN password policy? | Internal RAG only |
| How do I troubleshoot a Windows 11 update error? | Internal RAG first, external fallback |
| What is the latest PostgreSQL release? | External search |
| How do I request access to the finance system? | Internal RAG only |
| What does HTTP 502 mean? | Internal RAG first, external fallback |
| What is our database server's internal address? | Internal RAG only |
| Is there a recently published vulnerability affecting our software? | Public security advisory search, with authorized internal context if needed |

Scenarios where knowledge is missing, restricted, conflicting or out of date are in [§18.7](#187-missing-insufficient-and-out-of-date-knowledge).

## 18.7 Missing, Insufficient and Out-of-Date Knowledge

Retrieval fails in more ways than "nothing found". Each failure below is a distinct state with its own route and its own message to the employee. Treating them as one state is how a copilot ends up confidently wrong: a restricted document becomes "no such procedure exists", a timed-out search becomes "there are no advisories", and an outdated guide is presented as current.

### Evidence states

| State | How it is recognised | What the employee is told | What else happens |
|---|---|---|---|
| **Sufficient and current** | Permitted evidence covers the question and is within its freshness window | A grounded answer with citations | — |
| **Partial** | Evidence answers part of the question | The covered part, cited; external results fill the general part where allowed, labelled as external; what remains unknown is stated | — |
| **Not found, internal-only question** | No permitted internal evidence above the relevance threshold for an organization-specific question | That no approved documentation was found, with an offer to create a ticket or escalate. No external search, no guess. | Recorded as a knowledge gap |
| **Restricted** | Matching documents exist, but the caller is not permitted to see them | Exactly the same reply as *not found*. The existence, title or owner of a restricted document is never disclosed. The access-request path (§3.9) is offered where one is configured. | Recorded for administrators, without exposing the content to the caller |
| **Out of date (internal)** | The document is past its review date, or refers to a version or system that has been superseded | The answer with a visible warning giving the document's last-reviewed date | The document owner is notified. External vendor sources may be checked for changes, labelled as external, but never replace the internal procedure. |
| **Conflicting (internal)** | Two approved documents disagree | The current version is used (§4.2 versioning); if both are current, both are shown and the conflict is stated rather than resolved silently | Both document owners are notified |
| **Conflicting (internal vs external)** | Internal and external sources disagree | For organization policy and procedure, the internal source governs and the discrepancy is noted. For public facts such as release versions and advisories, the dated external source is shown and the internal document is flagged as possibly outdated. The employee is never told to deviate from company procedure on the strength of an external source. | The internal document's owner is notified |
| **No usable external result** | External results are empty, irrelevant, low-credibility, or too old for the question | That a reliable answer could not be established, with an offer to escalate | — |
| **Lookup unavailable** | Internal retrieval errored, the provider failed, timed out or rate-limited, or external search is disabled | That the lookup could not be completed. "Could not check" is never worded as "nothing found". Any internal answer still stands, and the employee can retry. | Logged as an operational failure (§7.9), not as a knowledge gap |
| **Sensitive, external needed** | The question needs public information, but sanitization would strip its meaning | That external search is not used for this question; internal evidence only, or escalation | — |
| **Ambiguous** | Too little detail to retrieve well, for example an error code without the product | A clarifying question, before any retrieval and in particular before any external search | — |

### Freshness

- **The model's own knowledge is not evidence.** A question about what is "latest", "current" or "recent" is never answered from the language model's training data. If the search fails, the copilot says it cannot confirm the current answer.
- **Every source shows its date where known:** the last-reviewed or updated date of an internal document, and the publication date of an external one. Answers to time-sensitive questions state the date they are accurate as of.
- **Freshness windows are configured per question type.** A security advisory goes stale faster than a configuration guide; an IT policy follows its own review cycle.
- **Internal documents carry review metadata:** owner, last-reviewed date and next review date, extending the metadata kept in §4.2.
- **Cached external results** carry their retrieval time and expire.
- **"Latest" and "approved" are different questions.** "What is the latest version of our VPN client?" combines a public fact (the vendor's latest release, external) and a company decision (the version approved for use, internal). The answer gives both and says which is which.

### Closing the loop

- Not-found, partial, out-of-date and conflict events feed the administration analytics (§7.9), so knowledge administrators can see which documentation is missing or stale.
- Repeated external fallbacks on the same topic indicate a missing internal document.
- External content is never ingested into the internal knowledge base automatically. It becomes internal knowledge only when an authorized person writes or approves a document.
- On escalation, the handover (§7.8) includes what was searched, what was found and why it was insufficient, so the technician does not repeat the search.

### Knowledge-gap scenarios

| Employee query | Situation | Expected behaviour |
|---|---|---|
| Which VPN profile should warehouse staff use? | No internal document covers it | Not found: say so, offer a ticket, record the gap. No external search, because the answer is organization-specific. |
| How do I set up the new VPN client? | The internal guide describes the previous major version | Out of date: give the internal steps with the last-reviewed date and a warning, notify the owner, and optionally cite the vendor's setup documentation as external |
| How do I connect to the finance reporting share? | The procedure exists but is restricted to the finance department, and the employee is in sales | Restricted: the same reply as not found, plus the access-request path |
| Is the vulnerability announced this week relevant to our VPN appliance? | The search provider times out | Lookup unavailable: say current advisories could not be checked; do not answer from model memory; offer a retry or escalation to the security team |
| What is the latest version of our VPN client? | Mixes a public fact with a company decision | Latest release from an external source, approved version from the internal catalogue, each labelled |
| I get error 0x80070005 when installing. | No product named | Ambiguous: ask which application before retrieving |
| The ERP guide says to install a runtime the vendor has since retired. | Internal and external sources conflict | The company procedure stands and the discrepancy is noted; the owner is notified; the employee is not told to deviate |

## 18.8 Proposed Backend Structure

Integrate the feature into the backend architecture without unnecessarily restructuring existing modules.

Suggested organization:

```text
backend/
└── app/
    ├── agents/
    │   ├── support_agent.py
    │   └── retrieval_router.py
    │
    ├── tools/
    │   ├── internal_search.py
    │   └── web_search.py
    │
    ├── services/
    │   ├── retrieval_service.py
    │   ├── web_search_service.py
    │   └── source_validation.py
    │
    ├── schemas/
    └── api/
```

This is a proposed logical organization. Adapt it to the existing codebase rather than creating duplicate modules or unnecessary abstractions.

## 18.9 Configuration

Use environment-based configuration.

Example:

```env
TAVILY_API_KEY=
TAVILY_ENABLED=true
TAVILY_SEARCH_DEPTH=basic
TAVILY_MAX_RESULTS=5
```

Ensure that secrets are never committed to version control or exposed to the frontend.

External search should be configurable so it can be disabled without affecting internal RAG functionality.

Because one deployment serves one organization, this flag is the organization's switch for external search ([§18.4](#additional-safeguards)).

## 18.10 Testing and Evaluation

<details>
<summary>Include tests for (11 items, plus 5 for §18.7)</summary>

Include tests for:

- Successful internal retrieval.
- Internal retrieval with insufficient evidence.
- Conditional external search invocation.
- Queries requiring direct external search.
- Sensitive queries being blocked from external transmission.
- External search API failures and timeouts.
- Irrelevant or low-quality search results.
- Conflicting information between internal and external sources.
- Source attribution and citation generation.
- Prompt injection attempts in retrieved web content.
- User authorization and internal document access restrictions.

For §18.7:

- A restricted document produces exactly the same reply as no document.
- A provider failure is reported as "could not check", not as "nothing found".
- Out-of-date internal documents are answered with their date and a warning.
- "Latest" or "current" questions are not answered from model knowledge when search is unavailable.
- Conflicting internal documents are surfaced, not silently resolved.

</details>

Evaluate the system's ability to determine when external search is necessary instead of invoking it indiscriminately. Routing metrics are listed in §15.

## 18.11 Architectural Principles

The following principles must guide implementation:

1. Internal enterprise knowledge remains the primary source for organizational information.
2. External web search supplements internal RAG; it does not replace it.
3. External retrieval must be selective and context-aware.
4. Confidential information must never leak to external providers.
5. Retrieved content must be evaluated before being used to generate answers.
6. Every externally sourced factual answer should provide source attribution.
7. The system must be able to acknowledge insufficient evidence.
8. Retrieval providers must remain replaceable through a provider abstraction.
9. Search capabilities must not bypass organizational policies or authorization boundaries.
10. Missing, restricted, out-of-date and unavailable evidence are different states, and the system reports each as what it is.

---

# 19. Audio Interaction

> **Status:** possible later capability, not committed. Nothing in this section is built or scheduled. It is outside the MVP (§16) and depends on the conversational support interface (§16 item 5) and source-grounded responses (§16 item 7). If the organization decides to build it, the decision is recorded as an ADR and this section becomes the specification.

The product may add voice as a way to talk to the copilot: an employee speaks instead of typing, and can have replies read aloud. Voice is an **input and output modality** for the existing conversation, not a separate assistant. Everything the copilot does with a typed message it does with a spoken one, under the same rules.

## 19.1 Why it may be needed

- **Hands and attention are busy.** A cashier with a queue, a warehouse operator holding a scanner or a technician inside a till cabinet cannot easily type step-by-step replies (§3.7 problems happen on the shop and warehouse floor).
- **Accessibility.** Some employees find typing slow or difficult because of motor or visual impairments, or limited confidence with written text.
- **Language.** Employees may describe a problem more naturally in speech, including in a local language. Which languages are supported is configuration, not core behaviour (§13); for CRDG this could include Chichewa alongside English, as a fictional assumption.

## 19.2 Scope if built

| In scope | Out of scope |
|---|---|
| Speech-to-text for the employee's messages | Telephone or IVR support lines |
| Optional text-to-speech for the copilot's replies and troubleshooting steps | Always-listening microphones or wake words |
| Push-to-talk on the web and mobile chat | Voice biometrics or speaker identification for sign-in |
| A transcript shown, and editable, before it is sent | Voice-only flows with no text equivalent |
| | Recording or transcribing calls between people |

Rules:

1. **Push to talk.** The microphone records only while the employee holds or toggles the control, so bystanders and customers nearby are not captured by accident.
2. **Transcript first.** Speech is transcribed and shown to the employee before it is sent, so recognition errors can be corrected. The conversation record stores the transcript as the employee's message.
3. **Same pipeline.** The transcript passes through exactly the same authorization, permission-filtered retrieval, sensitivity checks and prompt-injection handling as typed text (§7.4, §10, §18.4). It is untrusted input.
4. **Text is always available.** Every flow works without audio. Spoken replies are also shown as text, with their citations on screen; a citation is never read aloud in place of being shown.
5. **No spoken confirmation of actions.** A Level 2 controlled operation (§9) is confirmed with an explicit on-screen control, never by a spoken "yes", because transcription errors must not trigger actions.
6. **No secrets by voice.** The copilot never asks anyone to speak a password, MFA code or recovery key (§3.1). If a transcript appears to contain a secret, it is redacted before it is stored, logged or sent to a model, and the employee is told not to say it aloud.
7. **Authentication is unchanged.** Voice does not identify or authenticate anyone; identity stays with the organization's sign-in (§7.1).

## 19.3 Privacy and data handling

- Audio is personal data. Raw audio is **not retained by default**: it is deleted once transcribed. Any retention period is an explicit organization setting, and is audit-logged when changed.
- Employees are told when the microphone is recording and what happens to the audio. The browser's microphone permission is requested only when the employee first uses voice.
- Audio sent to a speech provider is internal data leaving the system, so the provider must be covered by the same data-processing terms as the chat model. Organizations that cannot send audio out can use a self-hosted speech model or leave voice switched off.
- Audit logs record that a message was spoken and which provider transcribed it, never the audio itself.

## 19.4 Providers and configuration

Speech-to-text and text-to-speech sit behind provider adapters, configured independently of the conversational model, in the same way as embeddings and reranking (§11). Do not assume a chat provider's speech features match its text features, or that every provider supports the same languages.

Voice is **off by default** and can be switched off without affecting text chat. Example configuration (placeholders):

```env
SPEECH_ENABLED=false
STT_PROVIDER=<configured-provider>
STT_MODEL=<configured-model-id>
TTS_PROVIDER=<configured-provider>
TTS_MODEL=<configured-model-id>
SPEECH_LANGUAGES=en
AUDIO_RETENTION_SECONDS=0
```

Verify actual provider and model availability before configuration.

## 19.5 Interface states

The interface names each state rather than failing silently:

- Microphone permission not yet asked, granted, or denied (with how to allow it again).
- No microphone available on this device.
- Recording, transcribing, and transcription failed (the employee's audio is not silently lost; they are asked to try again or type).
- Voice switched off by the organization: the control is not shown.

## 19.6 Evaluation

If built, voice is evaluated on support outcomes, not only recognition accuracy (§15):

- Word error rate on IT vocabulary: product names, error messages, ticket and asset identifiers (for example `INC-48213`, `LLW-01`), in each configured language.
- Accuracy in noisy shop-floor and warehouse conditions.
- Task completion parity: a troubleshooting flow completed by voice reaches the same outcome as the same flow typed.
- Secret redaction: spoken passwords and codes never reach storage, logs or a model.
- Latency from the end of speech to a shown transcript, and to the first spoken reply.

---

# 20. Instructions to Claude Code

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
14. Keep external web search optional, sanitized and subordinate to authorized internal knowledge (§18).
15. Report missing, restricted, out-of-date and unavailable evidence as such; never fill the gap from model knowledge (§18.7).
16. Build for a single organization. Multi-tenancy is out of scope; department, role and document permissions still apply everywhere (§13).
17. Treat audio interaction as a possible later capability (§19). Do not build it, or add speech dependencies, until the organization decides to; if it is built, voice is push-to-talk, off by default, and goes through the same pipeline and rules as typed text.

Use this document together with `CLAUDE.md`.

- `PROJECT_OVERVIEW.md` defines what the product is, the problems it solves, who uses it, and how it should behave.
- `CLAUDE.md` defines how Claude Code should work on the project, including engineering standards, architecture decisions, environment setup, repository conventions, testing, and implementation workflow.

The product requirements should guide implementation decisions. Do not change the product's intended behaviour simply to accommodate an easier implementation.
