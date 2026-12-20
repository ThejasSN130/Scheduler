# ANA

ANA (Agenda, Navigation & Analytics) is a single-user personal scheduling workspace built with React, Vite, Tailwind CSS, Express, and MongoDB. The client opens directly to the planner; there is no authentication or landing page. Its 24-hour planner displays times in 12-hour AM/PM format and supports overnight blocks by setting an end time earlier than the start. Routine forms default to class days Monday–Saturday and holidays Sunday, with custom holiday dates available.

## Run locally

1. Start MongoDB locally, or provide a MongoDB connection URI.
2. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI`.
3. Add a Google Gemini API key to `GEMINI_API_KEY` in `server/.env` to enable AI Quick Add, Auto-plan, and Rebalance. The default model is `gemini-3.5-flash-lite` (with automatic fallback to `gemini-3.8-flash`); set `GEMINI_MODEL` to override it.
4. Copy `client/.env.example` to `client/.env` if the API is not at `http://localhost:4000/api`.
5. In separate terminals:

   ```powershell
   cd server
   npm install
   npm run dev
   ```

   ```powershell
   cd client
   npm install
   npm run dev
   ```

The client runs at `http://localhost:5173`; the API health check is `http://localhost:4000/api/health`. Node.js 20.19 or newer is required by the server.

On first open, ANA asks you to set up a device passkey. Later visits require verification through the device's platform authenticator (which may use face recognition, a fingerprint, or a PIN). The passkey is stored in this browser; ANA does not receive face images. This is a local convenience lock only: the API and database remain accessible without authentication, so it is not suitable for protecting sensitive data from someone with network or developer-tools access.

WhatsApp messages are written to the server log until `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_ACCESS_TOKEN` are configured. Set `MY_WHATSAPP_NUMBER` or a recipient in the WhatsApp settings panel.

The WhatsApp Plugin also includes a local WhatsApp Web chatbot dashboard. On the first backend start, scan the QR code printed in the server terminal; the `LocalAuth` session is stored under `server/.wwebjs_auth/` and is ignored by Git. Use **WhatsApp Plugin → Web chatbot dashboard** to chat with ANA on the website without sending a WhatsApp message, manually send a message, or enter a prompt and recipient so ANA's reply is sent from the linked WhatsApp number. The chatbot status, logs, and send endpoints are restricted to loopback requests because this app does not have user authentication. `whatsapp-web.js` is an unofficial WhatsApp Web client and may expose the account to WhatsApp restrictions; use it only with an account you control and in accordance with WhatsApp's terms.

AI scheduling endpoints are available under `/api/ai`. AI-generated tasks and plans are previews; review and confirm them in the client before they are saved.

## Run with Docker

Make sure Docker Desktop (or Docker Engine with Compose) is running, then from the project root:

```powershell
docker compose up --build -d
```

- Client: `http://localhost:5173` (Nginx serves the built app and proxies `/api/` to the server container)
- API health check: `http://localhost:4000/api/health`
- MongoDB runs internally on the Compose network (data is persisted in the `mongo_data` volume) so it does not conflict with a local MongoDB instance on port `27017`.
- If `server/.env` exists, it is loaded automatically for optional keys (`GEMINI_API_KEY`, `GEMINI_MODEL`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `MY_WHATSAPP_NUMBER`); `MONGODB_URI` is overridden to `mongodb://mongo:27017/ana`.
- View WhatsApp QR code logs with:

  ```powershell
  docker compose logs -f server
  ```

  WhatsApp Web session data is persisted in the `wwebjs_auth` and `wwebjs_cache` volumes.
- Stop containers (keeping volumes): `docker compose down`
- Stop and delete all container volumes: `docker compose down -v`

> **Note on the WhatsApp Web dashboard in Docker:** The local-only chatbot endpoints (`/api/whatsapp/status`, `/logs`, `/send`, `/website-chat`) check that the request originates from loopback (`127.0.0.1` / `::1`). Under Docker bridge networking (including Nginx proxying and host port forwarding), requests reach the server container from a bridge IP and will return `403`. The rest of the app (planner, AI, analytics, WhatsApp Cloud API settings/test) works normally.
