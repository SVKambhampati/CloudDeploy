# CloudDeploy

A Kubernetes-based deployment platform — deploy Dockerized applications through a modern web dashboard.

> **Stage 5 complete:** Real Kubernetes deployments with health-checked rolling updates and automatic rollback, cluster monitoring with warning events, live pod log streaming, and one-click GitHub Codespaces.

---

## Architecture

```
clouddeploy/
├── frontend/          # Next.js 15 · React 19 · TypeScript · TailwindCSS · shadcn/ui · Clerk
├── backend/           # Express.js · TypeScript · Prisma ORM · @kubernetes/client-node
│   ├── prisma/        # PostgreSQL schema
│   ├── scripts/       # bench.ts — rollout benchmark
│   └── bench/         # benchmark results
├── .devcontainer/     # GitHub Codespaces: Docker-in-Docker + minikube + compose
├── docker-compose.yml # Local dev stack (DB + backend + frontend)
└── README.md
```

### How it fits together

```
Browser (Next.js :3000) ──── Clerk (auth)
    │
    │  /api/*  (Bearer token)
    ▼
Express API (:3001) ──────── Kubernetes API (current kubeconfig)
    │                          Deployments + Services
    ▼
PostgreSQL (:5432)   ←── Prisma ORM
```

The Next.js `next.config.ts` proxies `/api/*` requests to the backend, so the frontend never has to manage API base URLs in production.

---

## How deployments work

Creating a deployment, or posting a new image to an existing one, starts a **release**. The backend applies a Kubernetes Deployment + Service and watches the rollout:

- **Zero-downtime rolling update** — readiness probe, `maxUnavailable: 0` / `maxSurge: 1`, and a 5s `preStop` drain, so old pods keep serving until new ones are ready.
- **Fast failure detection** — pods stuck in `ImagePullBackOff`, `CrashLoopBackOff`, `ErrImagePull` and similar states fail the release immediately instead of waiting out Kubernetes' 600s progress deadline.
- **Automatic rollback** — a failed release re-applies the last successful image.
- Every release is recorded with its outcome, duration and rollback time; the dashboard stats are computed from these.

### Monitoring and logs

- The dashboard's **Cluster Health** card shows node readiness and CPU/memory (from metrics-server), plus pod counts. A **Warning events** card lists recent Kubernetes warnings (failed pulls, crash loops, failed probes) for *your* deployments only.
- The **Logs** page (`/dashboard/logs`, or the log icon on any deployment) streams a pod's output live over Server-Sent Events, with a level-coloured view, filter, follow/pause, and a 5,000-line cap. You can only stream pods that belong to your own deployments.

### Benchmark

`npm run bench` (in `backend/`) runs the rollout engine against the cluster your kubeconfig points at, in a `cd-bench` namespace, with an in-cluster load generator. Results go to `backend/bench/results.json`. It needs `nginx:1.27-alpine`, `nginx:1.28-alpine` and `busybox:1.37` to be pullable.

Latest run (local minikube, single run):

| Scenario | Result |
|---|---|
| Plain Deployment, 3 upgrades | 71 / 29,432 requests failed |
| CloudDeploy hardened, 3 upgrades | 0 / 64,876 requests failed |
| Bad image | rolled back — detected in 3.2s, restored in 0.6s, 0 failed requests |
| Crash loop | rolled back — detected in 3.1s, restored in 0.5s, 0 failed requests |

---

## Local Development (no Docker)

**Prerequisites:** Node.js 22+, PostgreSQL 16, a Clerk application, and a local Kubernetes cluster (e.g. minikube) with `kubectl` configured.

### 1. Start a cluster

```bash
minikube start
kubectl get nodes
```

The backend talks to whatever cluster your current kubeconfig context points at.

### 2. Install and configure

```bash
cd backend
npm install
cp .env.example .env   # set DATABASE_URL, CLERK_SECRET_KEY, CLERK_WEBHOOK_SECRET

cd ../frontend
npm install
cp .env.example .env.local   # set the Clerk keys
```

### 3. Set up the database

```bash
cd backend
npx prisma db push

# Optional: visual DB browser
npx prisma studio
```

### 4. Start both servers

```bash
# Terminal 1 — backend API
cd backend
npm run dev
# → http://localhost:3001

# Terminal 2 — frontend
cd frontend
npm run dev
# → http://localhost:3000
```

Visit **http://localhost:3000**, sign in, and you'll land on `/dashboard`.

### Clerk webhook (optional)

Point a Clerk webhook at `POST /api/webhooks/clerk` to sync user name, email and avatar. Without it, users are still created on their first deployment with a placeholder email.

---

## Local Development (Docker)

**Prerequisites:** Docker, a running minikube cluster on the same machine.

Put your Clerk keys in a `.env` file at the repo root (compose reads it):

```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=<your_clerk_publishable_key>
CLERK_SECRET_KEY=<your_clerk_secret_key>
```

```bash
docker compose up --build
docker compose exec backend npx prisma db push
```

Visit **http://localhost:3000**

The backend container mounts your `~/.kube` and `~/.minikube` read-only and, with `K8S_IN_DOCKER=1`, points the kubeconfig at `host.docker.internal` so it can reach minikube on the host. TLS verification is skipped in that mode, so it's for local dev only.

---

## GitHub Codespaces

1. Add `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` (and optionally `CLERK_WEBHOOK_SECRET`) as Codespaces secrets for this repo.
2. Create a codespace on a **4-core / 8 GB** machine.
3. `.devcontainer/postStart.sh` writes `.env`, starts minikube, brings up compose, syncs the database schema, and connects minikube to the compose network so the backend can reach it. The frontend opens on port 3000.

---

## API Endpoints

All endpoints except `/api/health` and `/api/webhooks/clerk` require a Clerk session token in `Authorization: Bearer <token>`.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Service health + DB status |
| GET | `/api/cluster` | Live node and pod state, plus recent Warning events for your deployments |
| GET | `/api/stats` | Signed-in user's deployment and release stats |
| GET | `/api/deployments` | List your deployments |
| GET | `/api/deployments/:id` | Get a single deployment |
| POST | `/api/deployments` | Create a deployment and roll it out (202) |
| GET | `/api/deployments/:id/releases` | Last 50 releases for a deployment |
| POST | `/api/deployments/:id/releases` | Roll to a new image; auto-rolls back on failure (202) |
| GET | `/api/deployments/:id/pods` | The deployment's pods, live from the cluster |
| GET | `/api/deployments/:id/logs?pod=<name>&lines=200` | Server-Sent Events stream of one of its pods (`event: line` / `end` / `error`) |
| DELETE | `/api/deployments/:id` | Remove the Kubernetes objects, then the record |
| POST | `/api/webhooks/clerk` | Clerk user sync (Svix-signed) |

### Example: create a deployment

```bash
curl -X POST http://localhost:3001/api/deployments \
  -H "Authorization: Bearer $CLERK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "my-app", "image": "nginx:1.27-alpine", "port": 80, "replicas": 2}'
```

`name` must be lowercase letters, digits and `-` (max 42 chars); it becomes the Kubernetes object name. `replicas` is 1–10, default 2.

### Example: release a new image

```bash
curl -X POST http://localhost:3001/api/deployments/<id>/releases \
  -H "Authorization: Bearer $CLERK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"image": "nginx:1.28-alpine"}'
```

---

## Database Schema

```prisma
model User {
  id          String  @id @default(cuid())
  clerkId     String  @unique
  email       String  @unique
  name        String?
  imageUrl    String?
  deployments Deployment[]
}

model Deployment {
  id        String           @id @default(cuid())
  name      String           // Kubernetes object name, unique per namespace
  image     String
  port      Int
  status    DeploymentStatus @default(pending)
  namespace String           @default("default")
  replicas  Int              @default(1)
  userId    String?
  releases  Release[]
}

model Release {
  id           String        @id @default(cuid())
  deploymentId String
  image        String
  status       ReleaseStatus @default(in_progress)
  reason       String?
  durationMs   Int?
  rollbackMs   Int?
  finishedAt   DateTime?
}

enum DeploymentStatus { pending | running | stopped | failed | deleting }
enum ReleaseStatus    { in_progress | succeeded | rolled_back | failed }
```

---

## Environment Variables

### Backend (`backend/.env`)

```env
PORT=3001
NODE_ENV=development
DATABASE_URL="postgresql://postgres:password@localhost:5432/clouddeploy"
CORS_ORIGIN=http://localhost:3000
CLERK_SECRET_KEY=<your_clerk_secret_key>
CLERK_WEBHOOK_SECRET=<your_clerk_webhook_secret>
```

### Frontend (`frontend/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=<your_clerk_publishable_key>
CLERK_SECRET_KEY=<your_clerk_secret_key>
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/dashboard
```

---

## Roadmap

| Stage | Status | Description |
|-------|--------|-------------|
| 1 | ✅ Done | Project setup + dashboard UI |
| 2 | ✅ Done | Authentication (Clerk) |
| 3 | ✅ Done | Kubernetes deployment engine, rolling deploys, automatic rollback, cluster health |
| 4 | ✅ Done | Kubernetes monitoring dashboard + warning events |
| 5 | ✅ Done | Live pod log streaming + Codespaces dev environment |
| 6 | 🔜 | GitHub CI/CD integration |
| 7 | 🔜 | HPA autoscaling |
| 8 | 🔜 | Production deployment (AWS/GCP) |
