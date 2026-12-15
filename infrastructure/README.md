# Infrastructure

Configuration for the local development data services. They are defined in
the root [docker-compose.yml](../docker-compose.yml); files in this folder are
mounted into those containers.

**Status:** the backend uses PostgreSQL, and SeaweedFS for uploaded documents
([ADR 0013](../docs/adr/0013-document-storage-through-the-s3-api.md)). The frontend's server keeps sign-in
sessions in Redis, and both applications use Keycloak as the local identity
provider ([ADR 0011](../docs/adr/0011-oidc-sign-in-with-a-backend-for-frontend.md)).

## Services

| Service | Image | Host address | Purpose (planned) |
|---|---|---|---|
| `postgres` | `pgvector/pgvector:1.0.0-pg18` | `127.0.0.1:5434` | Application data; later document chunks and embeddings |
| `redis` | `redis:8.8-alpine` | `127.0.0.1:6380` | Frontend sign-in sessions (database 0) and the Celery broker (database 1) |
| `keycloak` | `keycloak/keycloak:26.7.3` | `127.0.0.1:8180` | Local stand-in for the organization's OIDC identity provider |
| `seaweedfs` | `chrislusf/seaweedfs:4.57` | `127.0.0.1:8333` | S3-compatible storage for uploaded documents |

Ports are bound to `127.0.0.1` only and can be changed in `.env`.

**Object storage is SeaweedFS.** The specification named MinIO, but MinIO
no longer publishes its community image. The backend speaks only the S3 API,
so a deployment can use any S3-compatible service (ADR 0013).

SeaweedFS's S3 credentials are `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`
in the root `.env`, written to its config when the container starts. The
backend creates its bucket (`S3_BUCKET`) on first use when
`S3_CREATE_BUCKET=true`. Files live in the `seaweedfs-data` volume, so
`docker compose down -v` deletes them along with the database.

## Usage

From the repository root:

```bash
cp .env.example .env          # first time only
docker compose up -d          # start in the background
docker compose ps             # every service should be "healthy" (Keycloak takes ~30 s)
docker compose down           # stop, keeping data
docker compose down -v        # stop and delete all data
```

## Keycloak

Keycloak stands in for the identity provider a real organization already
runs (Entra ID, Okta, ...). Nothing in the applications is specific to it.
The `crdg` realm is imported from `keycloak/import/crdg-realm.json` when
the container is created. A realm is an organization's directory of people,
not an app: `crdg` stands for the fictional CRDG's directory, and IT Support Copilot is
one client registered in it, as it would be in the customer's own provider.
It defines:

- **Roles:** `employee`, `it_technician`, `it_administrator` and
  `org_administrator` (PROJECT_OVERVIEW.md §5).
- **A `department` user attribute.**
- **The `itsc-web` client**, used by the frontend's server. It is
  confidential, uses authorization code with PKCE (S256), and has password
  grants off. Its tokens carry the `itsc-api` audience and flat `roles` and
  `department` claims.

Secrets are placeholders filled from the root `.env` at import:
`KEYCLOAK_ITSC_WEB_CLIENT_SECRET` (must equal `OIDC_CLIENT_SECRET` in
`frontend/.env`) and `KEYCLOAK_DEMO_USER_PASSWORD`.

The demo users are fictional CRDG employees, and all share that password:

| Username | Department | Roles | Shows |
|---|---|---|---|
| `chikondi.banda` | Retail Operations | employee | Employee areas only |
| `tamanda.chirwa` | Finance and Accounting | employee | A second department |
| `kondwani.phiri` | Information Technology | employee, it_technician | The incident workspace |
| `thoko.mwale` | Information Technology | employee, it_technician, it_administrator | Must set up MFA (TOTP) at first sign-in |
| `mphatso.kachingwe` | Executive and General Administration | employee, org_administrator | Administration |
| `grace.nyirenda` | Procurement | none | Signed in, but no access to any area |

### Login theme

The realm's sign-in pages use the `itsc` theme in `keycloak/themes/itsc`. Its
template frames Keycloak's own forms (password, MFA code, MFA setup, errors)
in the app's split layout, and its stylesheet uses the app's colour tokens and
a self-hosted copy of Source Sans 3 (SIL Open Font License, see
`resources/fonts/SOURCE-SANS-LICENSE.md`). Wording lives in
`messages/messages_en.properties`, including the hints inside the fields
("e.g. firstname.lastname or your work email", "6-digit code"). To show those
hints, `login.ftl`, `login-otp.ftl` and `login-config-totp.ftl` are copies of
Keycloak 26.7.3's own with only placeholders added: re-copy them when
upgrading Keycloak. Dev mode does not cache themes, so an edit
shows on the next page load; keep the brand panel in step with
`frontend/src/components/auth/auth-layout.tsx`.

### Admin console

The admin console is at http://localhost:8180/admin, using
`KEYCLOAK_ADMIN_USERNAME` and `KEYCLOAK_ADMIN_PASSWORD`.

Each demo user has a fixed `id` in the realm file, so their token subject, and
with it their record and tickets in the app's database, survives recreating
the container. Dev mode keeps Keycloak's data inside the container. Changes made in the
console, MFA enrolment included, last until the container is recreated
(`docker compose down`, or a change to its configuration). The realm file is
then imported again. To change the realm for everyone, edit the file.

## Layout

```text
infrastructure/
├── keycloak/
│   ├── import/
│   │   └── crdg-realm.json     # realm, roles, client and demo users
│   └── themes/itsc/login/      # sign-in pages in the app's design
└── postgres/
    └── init/           # SQL run once when the data volume is first created
        └── 01-extensions.sql   # enables pgvector
```

Init scripts run only on an empty volume. After changing one, recreate the
volume with `docker compose down -v`.
