# RelayDesk — Consent-First Remote Support Platform

RelayDesk is a full-stack MERN remote support and real-time WebRTC screen sharing application. It pairs a zero-install customer join experience (`/join`) with an authenticated Support Engineer console (`/dashboard`) and peer-to-peer WebRTC media rooms (`/session/:code`).

## Architecture Overview

- **Frontend (`client/`)**: React 19, Vite, Tailwind CSS v4, React Router, Motion, Lucide React, Socket.IO Client, and native browser WebRTC (`RTCPeerConnection` + `getDisplayMedia`).
- **Backend (`server/` + `server.ts`)**: Node.js, Express, MongoDB with Mongoose, Socket.IO signaling, JWT authentication (`Authorization: Bearer`), `bcryptjs` password hashing, Zod request validation, Helmet, CORS, and rate limiting.

### Directory Structure

```text
client/
  components/     Reusable UI, navigation, 6-digit input, WebRTC video stage & controls
  context/        In-memory AuthContext & ToastContext
  hooks/          useWebRTC (Perfect Negotiation + stats), useCountdown
  layouts/        PublicLayout, DashboardLayout
  pages/          JoinPage, LoginPage, LiveSessionPage, Dashboard pages
  services/       Typed REST API client & authenticated Socket.IO client
  styles/         Global Tailwind v4 stylesheet & typography tokens
  utilities/      Duration, countdown, and date formatters
server/
  config/         Environment loader, MongoDB connection, STUN/TURN config
  controllers/    Auth, Session, and WebRTC ICE controllers
  middleware/     JWT verification, RBAC, rate limiters, global error handler
  models/         User, SupportSession, SessionParticipant, AuditLog
  routes/         Express API routers
  services/       Session code allocation, expiration sweeps, audit logging
  socket/         Authenticated Socket.IO rooms & WebRTC signaling
  utilities/      CSPRNG codes/IDs, JWT signing, Zod schemas
```

## Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your values:
   - `MONGODB_URI`: MongoDB connection string (e.g. `mongodb://127.0.0.1:27017/relaydesk` or MongoDB Atlas URI). If omitted in development, an embedded `MongoMemoryServer` starts automatically.
   - `JWT_SECRET`: Secret used to sign engineer and participant JWTs (defaults to an ephemeral CSPRNG secret in memory if omitted).
   - `ADMIN_SUPPORT_PASSCODE`: Optional passcode required when claiming the initial administrator account at `/login`.

3. **Run development server** (Express + Socket.IO + Vite on port 3000):
   ```bash
   npm run dev
   ```

4. **Initialize your Support Engineer account**:
   Navigate to `/login`. On first launch against a fresh database, you will be prompted to create the initial Support Administrator account.

## Production TURN Server Configuration

WebRTC uses STUN for NAT discovery and TURN to relay encrypted media when either participant is behind a symmetric NAT or strict corporate firewall.

1. Deploy a TURN server such as **coturn** on a public host with UDP/TCP port `3478` and TLS port `5349` open.
2. Configure the following environment variables on your production server:
   ```env
   STUN_URLS=stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302
   TURN_URL=turns:turn.yourdomain.com:5349?transport=tcp
   TURN_USERNAME=relaydesk-turn-user
   TURN_CREDENTIAL=your-strong-turn-secret
   ```
3. Authenticated participants automatically receive these ICE servers via `GET /api/webrtc/ice-config`.

## Production Deployment

1. Build the frontend bundle:
   ```bash
   npm run build
   ```
2. Set `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `APP_URL`, `CORS_ORIGIN`, and TURN credentials in your hosting environment.
3. Start the production server:
   ```bash
   npm start
   ```




