# Auth & Profile Microservices

A small NestJS microservices monorepo demonstrating an API Gateway fronting two
independent services:

- **auth-service** — registration, login, JWT issuance, and a gRPC endpoint used by other services to validate tokens.
- **profile-service** — user profile read/update, validating tokens via gRPC against `auth-service`.
- **api-gateway** — single public entry point. Proxies HTTP traffic to the services, enforces rate limiting (Redis) and JWT verification.

The project is a pnpm workspace orchestrated with simple root scripts, using Drizzle ORM + Neon Postgres for persistence and gRPC (`@nestjs/microservices`) for service-to-service calls.

---

## Architecture

```mermaid
flowchart LR
  Client[Client / .http files]

  subgraph GW["api-gateway :3000"]
    Throttler["ThrottlerGuard (Redis)"]
    JWT["JwtGuard (local verify)"]
    Proxy["Axios proxy"]
  end

  Auth["auth-service :3001\nHTTP + gRPC :5001"]
  Profile["profile-service :3002\nHTTP"]
  Redis[("Redis :6379")]
  DB[("Neon Postgres")]
  AuthGRPC["ValidateToken (gRPC)"]

  Client -->|HTTP| Throttler --> JWT --> Proxy
  Proxy -->|/api/auth/*| Auth
  Proxy -->|/api/profile/*| Profile

  Throttler -. rate-limit counters .-> Redis
  Auth --> DB
  Profile --> DB
  Profile -->|gRPC ValidateToken| AuthGRPC
  AuthGRPC --- Auth
```

### Request flow

1. Client calls the gateway (e.g. `POST http://localhost:3000/api/auth/login`).
2. The global `ThrottlerGuard` checks Redis for the rate-limit window (100 requests / 60s).
3. Public routes (`/api/auth/register`, `/api/auth/login`) skip JWT verification; all other routes run `JwtGuard`, which verifies the token locally with `JWT_SECRET`.
4. The request is forwarded with Axios to `AUTH_SERVICE_URL` or `PROFILE_SERVICE_URL`, preserving the original path.
5. `profile-service` validates the bearer token by calling `auth-service` over gRPC (`AuthService.ValidateToken`), wrapped in a circuit breaker, before reading/updating the profile.

---

## Services

| Service | HTTP port | Other | Responsibility |
| --- | --- | --- | --- |
| `api-gateway` | `3000` | — | Public entry point, rate limiting, JWT verification, proxying |
| `auth-service` | `3001` | gRPC `5001` | Users, auth, JWT signing, token validation via gRPC |
| `profile-service` | `3002` | — | Profiles, token validation via gRPC to auth |
| Redis | `6379` | — | Throttler storage (Docker) |
| Neon Postgres | — | managed | `users` and `profiles` tables |

---

## Tech stack

- **NestJS 11** (Express 5) + TypeScript
- **pnpm** workspaces
- **Drizzle ORM** with `@neondatabase/serverless` (Neon HTTP driver)
- **gRPC** via `@nestjs/microservices` + `@grpc/grpc-js`
- **JWT** via `@nestjs/jwt`, passwords hashed with **bcrypt**
- **Rate limiting** via `@nestjs/throttler` + `nestjs-throttler-storage-redis` (ioredis)
- **Validation** via `class-validator` / `class-transformer`
- **Axios** for gateway proxying

---

## Repository layout

```
microservice-nest/
├── apps/
│   ├── api-gateway/           # public proxy + guards
│   │   └── src/
│   │       ├── gateway/       # GatewayController (proxy routes)
│   │       ├── auth/          # JwtGuard, @Public, @CurrentUser
│   │       ├── app.module.ts  # Throttler + JWT + Redis
│   │       └── main.ts
│   ├── auth-service/
│   │   └── src/
│   │       ├── auth/          # controller, service, repository
│   │       ├── dto/           # RegisterDto, LoginDto
│   │       ├── guards/        # JwtAuthGuard
│   │       ├── db/            # Drizzle schema + client
│   │       └── main.ts        # HTTP + gRPC bootstrap
│   └── profile-service/
│       └── src/
│           ├── profile/       # controller, service, DTO
│           ├── clients/       # AuthClient (gRPC)
│           ├── common/        # CircuitBreaker
│           ├── auth/          # GrpcAuthGuard
│           ├── db/            # Drizzle schema + client
│           └── main.ts
├── libs/
│   └── shared/                # @auth-profile/shared
│       └── src/proto/auth.proto
├── docker-compose.yml         # Redis
├── pnpm-workspace.yaml
├── *.http                     # REST Client request collections
└── package.json
```

---

## Prerequisites

- Node.js 20+ (Node 22/24 recommended)
- pnpm (`corepack enable && corepack prepare pnpm@latest --activate`)
- Docker (for Redis)
- A Postgres database (the project targets Neon; any Postgres works)

---

## Getting started

### 1. Install dependencies

```bash
pnpm install
```

### 2. Start Redis

```bash
pnpm docker:up
# or
docker compose up -d
```

### 3. Configure environment variables

Create an `.env` file in each app. **The `JWT_SECRET` must be identical in
`auth-service` and `api-gateway`** — the gateway verifies tokens that the auth
service signs.

`apps/auth-service/.env`

```dotenv
DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require
JWT_SECRET=replace-with-a-strong-shared-secret
PORT=3001
GRPC_PORT=5001
```

`apps/profile-service/.env`

```dotenv
DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require
AUTH_SERVICE_GRPC_URL=localhost:5001
PORT=3002
```

`apps/api-gateway/.env`

```dotenv
JWT_SECRET=replace-with-a-strong-shared-secret
REDIS_URL=redis://localhost:6379
AUTH_SERVICE_URL=http://localhost:3001
PROFILE_SERVICE_URL=http://localhost:3002
PORT=3000
```

### 4. Run database migrations

Both services share the same database. From each app directory (or with `--filter`):

```bash
pnpm --filter auth-service db:generate
pnpm --filter auth-service db:migrate
pnpm --filter profile-service db:generate
pnpm --filter profile-service db:migrate
```

### 5. Start the services

Run each in its own terminal (order: Redis → auth → profile → gateway):

```bash
pnpm auth      # docker:up + auth-service start:dev (:3001, gRPC :5001)
pnpm profile   # docker:up + profile-service start:dev (:3002)
pnpm gateway   # docker:up + api-gateway start:dev (:3000)
```

> Each `pnpm --filter <app> start:dev` runs with the app folder as the working
> directory. This matters because the gRPC `.proto` path is resolved relative to
> `process.cwd()` (`../../libs/shared/src/proto/auth.proto`).

---

## API reference

All public traffic should go through the gateway on `http://localhost:3000`.

### Gateway routes

| Method | Path | Auth | Forwards to |
| --- | --- | --- | --- |
| `ALL` | `/api/auth/register` | Public | auth-service |
| `ALL` | `/api/auth/login` | Public | auth-service |
| `ALL` | `/api/auth{/*path}` | JWT | auth-service |
| `ALL` | `/api/profile{/*path}` | JWT | profile-service |

The `{/*path}` syntax is path-to-regexp v8 (Express 5) syntax for an optional
trailing path, so both `/api/profile` and `/api/profile/anything` match.

### auth-service

Base path: `/api/auth`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Create a user and return a JWT |
| `POST` | `/api/auth/login` | Public | Validate credentials and return a JWT |
| `GET` | `/api/auth/me` | Bearer | Return the current user from the token |

Register / Login request body:

```json
{ "email": "user@example.com", "password": "secret123" }
```

Success response:

```json
{
  "user": { "id": "uuid", "email": "user@example.com", "createdAt": "...", "updatedAt": "..." },
  "token": "<jwt>"
}
```

### profile-service

Base path: `/api/profile` (token required)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/profile` | Get the current user's profile (creates a blank one if missing) |
| `PATCH` | `/api/profile` | Update the current user's profile |

Update body (`email` is required, everything else optional):

```json
{ "email": "user@example.com", "firstName": "Jane", "lastName": "Doe", "bio": "...", "avatarUrl": "..." }
```

### gRPC — AuthService

Defined in `libs/shared/src/proto/auth.proto`:

```proto
service AuthService {
  rpc ValidateToken(ValidateTokenRequest) returns (ValidateTokenResponse);
}
```

Used internally by `profile-service` to validate bearer tokens.

---

## Data model

`users` (auth-service)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | PK, default random |
| `email` | varchar(255) | unique, not null |
| `password` | text | bcrypt hash |
| `created_at` | timestamp | default now |
| `updated_at` | timestamp | default now |

`profiles` (profile-service)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | PK, default random |
| `user_id` | uuid | unique, not null |
| `email` | varchar(255) | unique, not null |
| `first_name` | varchar(255) | default `''` |
| `last_name` | varchar(255) | default `''` |
| `bio` | text | default `''` |
| `avatar_url` | text | default `''` |
| `created_at` / `updated_at` | timestamp | default now |

---

## Rate limiting

The gateway applies `ThrottlerGuard` globally: **100 requests per 60 seconds per
client**, stored in Redis (`ThrottlerStorageRedisService`). If Redis is
unreachable, the guard cannot read counters and requests will fail — make sure
Redis is running and `REDIS_URL` is correct.

## Resilience

`profile-service` wraps the gRPC `ValidateToken` call in a `CircuitBreaker`
(5 failures opens the circuit for 10s, then half-opens to probe). While the
circuit is open, profile requests fail fast instead of hammering a downed auth
service.

---

## Scripts

Root `package.json`:

| Script | Action |
| --- | --- |
| `pnpm docker:up` | Start Redis via Docker Compose |
| `pnpm auth` | Start auth-service in watch mode (starts Redis first) |
| `pnpm profile` | Start profile-service in watch mode (starts Redis first) |
| `pnpm gateway` | Start api-gateway in watch mode (starts Redis first) |

Per app (`pnpm --filter <app> <script>`):

| Script | Action |
| --- | --- |
| `build` | `nest build` |
| `start:dev` | `nest start --watch` |
| `start:prod` | `node dist/main` |
| `lint` | ESLint (with `--fix`) |
| `test` / `test:e2e` | Jest unit / e2e tests |
| `db:generate` / `db:migrate` | Drizzle Kit generate / migrate |

---

## HTTP collections

REST Client (`.http`) files are included at the repo root:

- `auth-service.http` — calls auth-service directly on `:3001`
- `profile-service.http` — calls profile-service directly on `:3002`
- `gateway-service.http` — calls everything through the gateway on `:3000`

Obtain a token from the login request and set the `@token` variable before
calling protected routes.

---

## Troubleshooting

**`[ioredis] Unhandled error event: AggregateError [ECONNREFUSED]`**

Redis is not running or `REDIS_URL` is wrong. Run `pnpm docker:up` and confirm
`redis-cli ping` returns `PONG`. Also check the env var name is exactly
`REDIS_URL`.

**`400 Bad Request: Unexpected non-whitespace character after JSON at position N`**

The request body contains more than one JSON document (e.g. two `{...}` objects
pasted together). Send exactly one JSON object per request with
`Content-Type: application/json`.

**`401 Unauthorized` on `/api/profile` through the gateway**

`JWT_SECRET` differs between `auth-service` (signs tokens) and `api-gateway`
(verifies them). Set both to the same value and restart both processes.
Watch mode does not reload `.env`, so a restart is required after changing it.

**`404 Cannot GET /api/profile` on the gateway**

Under Express 5 / path-to-regexp v8, `@All('api/profile/*')` does **not** match
the bare `/api/profile` (the wildcard needs a trailing segment). Use
`@All('api/profile{/*path}')`, as the current controller does.

**`400` on `PATCH /api/profile`**

`UpdateProfileDto` requires `email`. Include it in the body alongside the fields
you want to change.

---

## License

UNLICENSED — internal/learning project.
