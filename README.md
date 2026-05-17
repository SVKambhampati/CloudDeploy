# CloudDeploy

A Kubernetes-based deployment platform — deploy Dockerized applications through a modern web dashboard.

> **Stage 1 complete:** Project setup, dashboard UI, and local dev environment.

---

## Architecture

```
clouddeploy/
├── frontend/          # Next.js 14 · TypeScript · TailwindCSS · shadcn/ui
├── backend/           # Express.js · TypeScript · Prisma ORM
│   └── prisma/        # PostgreSQL schema + migrations
├── docker-compose.yml # Full local dev stack
└── README.md
```

### How it fits together

```
Browser (Next.js :3000)
    │
    │  /api/* rewrites
    ▼
Express API (:3001)
    │
    ▼
PostgreSQL (:5432)   ←── Prisma ORM
```

The Next.js `next.config.ts` proxies `/api/*` requests to the backend, so the frontend never has to manage API base URLs in production.

---

## Local Development (no Docker)

**Prerequisites:** Node.js 20+, PostgreSQL 16

### 1. Clone and install

```bash
# Install backend deps
cd backend
npm install
cp .env.example .env   # edit DATABASE_URL if needed

# Install frontend deps
cd ../frontend
npm install
cp .env.example .env.local
```

### 2. Set up the database

```bash
cd backend

# Push schema to DB (creates tables)
npx prisma db push

# Optional: open Prisma Studio (visual DB browser)
npx prisma studio
```

### 3. Start both servers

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

Visit **http://localhost:3000** — you'll be redirected to `/dashboard`.

---

## Local Development (Docker)

**Prerequisites:** Docker Desktop

```bash
# Start all services (DB + backend + frontend)
docker compose up --build

# Run DB migrations inside the backend container
docker compose exec backend npx prisma db push
```

Visit **http://localhost:3000**

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Service health + DB status |
| GET | `/api/deployments` | List all deployments |
| GET | `/api/deployments/:id` | Get single deployment |
| POST | `/api/deployments` | Create deployment |
| DELETE | `/api/deployments/:id` | Delete deployment |

### Example: create a deployment

```bash
curl -X POST http://localhost:3001/api/deployments \
  -H "Content-Type: application/json" \
  -d '{"name": "my-app", "image": "nginx:latest", "port": 80}'
```

---

## Database Schema

```prisma
model User {
  id          String       @id @default(cuid())
  email       String       @unique
  deployments Deployment[]
}

model Deployment {
  id        String           @id @default(cuid())
  name      String
  image     String
  port      Int
  status    DeploymentStatus @default(pending)
  namespace String           @default("default")
  replicas  Int              @default(1)
  userId    String?
}

enum DeploymentStatus { pending | running | stopped | failed | deleting }
```

---

## Environment Variables

### Backend (`backend/.env`)

```env
PORT=3001
NODE_ENV=development
DATABASE_URL="postgresql://postgres:password@localhost:5432/clouddeploy"
CORS_ORIGIN=http://localhost:3000
```

### Frontend (`frontend/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
```

---

## Roadmap

| Stage | Status | Description |
|-------|--------|-------------|
| 1 | ✅ Done | Project setup + dashboard UI |
| 2 | 🔜 | Authentication (Clerk / Auth.js) |
| 3 | 🔜 | Docker deployment engine + kubectl |
| 4 | 🔜 | Kubernetes monitoring dashboard |
| 5 | 🔜 | Pod logs + terminal viewer |
| 6 | 🔜 | GitHub CI/CD integration |
| 7 | 🔜 | HPA, rolling deploys, rollbacks |
| 8 | 🔜 | Production deployment (AWS/GCP) |
