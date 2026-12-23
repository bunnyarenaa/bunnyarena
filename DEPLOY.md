# Putting BunnyArena online (Render + Supabase)

## 1. Supabase

Create a Supabase project. Click **Connect** and copy the **Session pooler** connection string (the host ends in `pooler.supabase.com`; use port `5432`). Do not use Direct Connection for Render: the direct endpoint may resolve only to IPv6, while the Session Pooler is the IPv4-compatible option.

Replace `[YOUR-PASSWORD]` with the database password. If the password contains URL-reserved characters such as `@`, `#`, `/`, `:` or `?`, URL-encode those characters. Keep the completed connection string private.

## 2. GitHub

Push the project source to your GitHub repository. Do not upload `node_modules`, `dist`, `.env` files, or credentials. The included `.gitignore` excludes these by default.

## 3. Render

Create or open a **Web Service** connected to this repository and the `main` branch. This ZIP does not include a `render.yaml`, so use the Web Service setup rather than Blueprint. Use:

- Build command: `npm install && npm run build`
- Start command: `npm start`

Keep this app as a single running instance because live player/room state is held in server memory.

## 4. Environment variables

Set these in Render → Environment:

- `DATABASE_URL` = the full Supabase Session Pooler connection string
- `NODE_ENV` = `production`
- `ADMIN_USER` = your chosen BunnyArena admin username (3–16 letters, digits or underscores)

`ADMIN_USER` must match the account username you register. If omitted, the code defaults to `bubi`. Set it before sharing the game publicly, then register that account before announcing the game. Never put the database URL in source code or commit it to GitHub.

## 5. Deploy

Deploy the service. The database tables are created automatically when the server starts with `DATABASE_URL` set. Register the username configured in `ADMIN_USER`.

On Render's free plan, the service may sleep after inactivity, so the first visit after a sleep can take about a minute.
