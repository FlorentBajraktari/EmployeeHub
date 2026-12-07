# EmployeeHub

**Multi-company workforce management for small and medium-sized businesses.**

EmployeeHub brings employee administration, work scheduling, time tracking and field operations into a single application. It is designed for businesses that coordinate teams across different work locations, including construction, painting, cleaning and facility services.

> Project status: development-stage application with a multi-company foundation. Production readiness and tenant isolation require further validation.

## Features

| Module | Capabilities |
| --- | --- |
| Company management | Create and update company profiles, including industry and logo |
| Authentication | Registration, login, JWT bearer authentication and profile management |
| Employee management | Administrator and employee roles, team management and invitation codes |
| Work scheduling | Calendar-based planning, work locations, notes, working days, days off, sickness and vacation |
| Time tracking | Clock-in/out, active entries, work locations, notes and calculated hours |
| Manual time entries | Create, update and delete time records through the API |
| Materials | Record material usage, quantities, units and project locations |
| Work photos | Capture or submit work documentation with descriptions and project locations |
| Company vehicles | Manage vehicles, registration plates and employee assignments |
| Reports | Weekly and monthly working-hours and material-usage summaries |

## Typical workflow

1. An administrator registers and creates a company profile.
2. The administrator generates invitation codes for employees.
3. Employees accept invitations and join the company.
4. Teams coordinate assignments through the work calendar.
5. Employees record working time, materials and work photos.
6. Administrators review operational records and reports.

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React Native 0.81.5, React 19, Expo SDK 54, TypeScript |
| Navigation | Expo Router |
| HTTP client | Axios |
| Backend | Python, FastAPI 0.110.1, Uvicorn |
| Database | MongoDB, Motor async driver |
| Validation | Pydantic |
| Authentication | JWT (HS256), HTTP Bearer, bcrypt via Passlib |
| Tooling | Yarn Classic, ESLint, pytest dependency |

Versions reflect the repository manifests; they are not a claim of current upstream support.

## Architecture

```mermaid
flowchart TD
    A[Administrator] --> C[Expo / React Native client]
    B[Employee] --> C
    C -->|REST API / JWT| D[FastAPI backend]
    D -->|Motor async driver| E[(MongoDB)]
```

The backend exposes a REST API under `/api`. Company identifiers associate users and operational records with their respective organizations. Role and company checks are part of the application design; comprehensive authorization and cross-company isolation testing remains necessary before a commercial rollout.

## Repository structure

```text
EmployeeHub/
├── backend/
│   ├── server.py             # API, models and business logic
│   └── requirements.txt      # Python dependencies
├── frontend/
│   ├── app/                  # Expo Router screens
│   │   ├── (tabs)/            # Dashboard, calendar, team, cars, reports, profile
│   │   ├── auth/              # Login, registration and invitation acceptance
│   │   ├── member/            # Employee detail screen
│   │   └── setup/             # Company setup
│   ├── src/
│   │   ├── context/          # Authentication context
│   │   └── services/api.ts   # Axios API configuration
│   ├── assets/
│   ├── app.json
│   └── package.json
├── tests/
├── test_reports/
├── backend_test.py
├── debug_test.py
├── detailed_clock_test.py
├── final_test.py
└── README.md
```

## Local development

The following instructions are derived from the source and dependency manifests. A clean installation and end-to-end startup have not yet been verified.

### Prerequisites

- Git
- Python (3.11 suggested for local validation)
- Node.js compatible with Expo SDK 54 and Yarn Classic 1.22.22
- A running MongoDB instance or a dedicated development database
- Expo-compatible device, emulator or browser for client testing

### 1. Clone the repository

```bash
git clone https://github.com/FlorentBajraktari/EmployeeHub.git
cd EmployeeHub
```

### 2. Configure and run the backend

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment on Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

On macOS or Linux:

```bash
source .venv/bin/activate
```

Install dependencies:

```bash
python -m pip install -r requirements.txt
```

The requirements include `emergentintegrations==0.1.0`; access to this dependency may need to be resolved in a standalone environment. Do not silently remove dependencies if installation fails.

Create a local `backend/.env` file:

```dotenv
MONGO_URL=mongodb://127.0.0.1:27017
DB_NAME=employeehub_dev
JWT_SECRET=REPLACE_WITH_A_RANDOM_SECRET
```

Generate a strong secret locally and replace the placeholder:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

Start the API from the `backend` directory:

```bash
python -m uvicorn server:app --host 0.0.0.0 --port 8000 --reload
```

Local API resources:

- API root: <http://localhost:8000/api/>
- Swagger UI: <http://localhost:8000/docs>
- OpenAPI schema: <http://localhost:8000/openapi.json>

### 3. Configure and run the frontend

In a separate terminal, from the repository root:

```bash
cd frontend
yarn install
```

Create `frontend/.env`:

```dotenv
EXPO_PUBLIC_BACKEND_URL=http://localhost:8000
```

Use the backend origin without the `/api` suffix; the Axios client appends it automatically. For a physical device, use the development computer's reachable LAN IP instead of `localhost`. An Android emulator typically uses `10.0.2.2` for the host computer.

```bash
yarn start
```

Available package scripts:

```bash
yarn android
yarn ios
yarn web
yarn lint
```

These are configured development targets; successful builds on all platforms have not yet been verified.

### Environment variables

| Variable | Location | Purpose |
| --- | --- | --- |
| `MONGO_URL` | Backend | Required MongoDB connection URI |
| `DB_NAME` | Backend | Database name; set explicitly for each environment |
| `JWT_SECRET` | Backend | Required signing secret |
| `EXPO_PUBLIC_BACKEND_URL` | Frontend | Backend origin; set for standalone clients |

Never commit real credentials or put secrets in `EXPO_PUBLIC_*` variables, which are exposed to clients.

## API overview

All paths below are relative to `/api`. See the generated OpenAPI documentation for request schemas and response details.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/auth/register` | Register |
| POST | `/auth/login` | Authenticate |
| GET, PUT | `/auth/me` | Read or update own profile |
| POST | `/auth/accept-invitation` | Join a company |
| POST | `/companies` | Create company |
| GET, PUT | `/companies/me` | Read or update company |
| GET, POST | `/invitations` | List or create invitations |
| GET | `/invitations/check/{invite_code}` | Check invitation |
| DELETE | `/invitations/{invitation_id}` | Delete invitation |
| GET | `/team` | List team members |
| GET, PUT, DELETE | `/team/{user_id}` | Team member operations |
| GET, POST | `/cars` | List or create vehicles |
| PUT, DELETE | `/cars/{car_id}` | Update or delete vehicles |
| POST | `/time-entries/clock-in` | Start work session |
| POST | `/time-entries/{entry_id}/clock-out` | End work session |
| GET | `/time-entries` | Retrieve time records |
| GET | `/time-entries/active` | Retrieve active sessions |
| GET | `/time-entries/my-active` | Retrieve own active session |
| POST | `/time-entries/manual` | Create manual record |
| PUT, DELETE | `/time-entries/{entry_id}` | Modify or delete record |
| GET, POST | `/schedules` | Retrieve or create schedules |
| DELETE | `/schedules/{schedule_id}` | Delete schedule |
| GET, POST | `/materials` | Retrieve or record material usage |
| DELETE | `/materials/{material_id}` | Delete material record |
| GET, POST | `/photos` | Retrieve or submit work photos |
| DELETE | `/photos/{photo_id}` | Delete photo |
| GET | `/reports/hours` | Working-hours report |
| GET | `/reports/materials` | Material-usage report |

Protected routes require an `Authorization: Bearer <access_token>` header. Authorization rules depend on the endpoint. JWT access tokens are configured with a 24-hour lifetime.

## Testing and quality assurance

The repository contains backend integration and diagnostic scripts, including `backend_test.py`, `debug_test.py`, `detailed_clock_test.py` and `final_test.py`, alongside historical test reports.

**Before running these scripts:** inspect their target URLs and credentials. At least `backend_test.py` targets a hosted preview environment by default and contains workflows that create or modify records. Use an isolated test instance and disposable database, never a production or customer environment.

Frontend linting is available through `yarn lint`. No current passing test count, CI status or production build is asserted in this documentation.

## Security and deployment considerations

The application uses JWT authentication and bcrypt password hashing. Before deployment with real customer data:

- Verify role enforcement and tenant isolation for every company-scoped operation.
- Restrict the current wildcard CORS configuration to approved origins.
- Use HTTPS, securely managed secrets and restricted database credentials.
- Review token lifecycle, invitation handling, input validation and rate limiting.
- Review storage and size limits for base64-encoded photos and logos.
- Establish backups, recovery procedures, audit logging and operational monitoring.
- Validate privacy and retention requirements for employee records and photographs.

## Proposed SaaS roadmap

The following are proposed enhancements, not claims of existing functionality:

- Automated tenant-isolation and authorization regression tests.
- Monthly and annual Excel/CSV exports for payroll preparation and administrative workflows.
- Overtime rules, Swiss public-holiday support and configurable leave policies.
- Subscription billing, plan limits and tenant lifecycle management.
- Production deployment pipeline, monitoring and backup automation.
- Repository hygiene, including excluding generated Metro cache files from version control.

## Author

**Florent Bajraktari** — Python and full-stack application development.

- GitHub: [FlorentBajraktari](https://github.com/FlorentBajraktari)
- Portfolio: [florentdev.online](https://florentdev.online)

## License

No license is asserted here. Contact the repository owner for permission regarding reuse, redistribution or commercial use.
