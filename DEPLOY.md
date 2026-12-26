# Putting BunnyArena online (Render + Supabase)

1. Supabase: create a project. Click **Connect** (top of the dashboard) and copy the
   **Session pooler** connection string (host ends in pooler.supabase.com, port 5432).
   Do NOT use the "Direct connection" string: it only works over IPv6 and Render cannot reach it.
   Put your database password in place of [YOUR-PASSWORD]. If it has symbols like @ # / : ? encode them,
   or reset it to letters and numbers only.
2. Push this folder to a GitHub repository (do not upload node_modules).
3. Render: New > Web Service (or Blueprint, it reads render.yaml) and pick the repository.
   Build command: npm install && npm run build   Start command: npm start
4. Environment variables: DATABASE_URL = the string from step 1, NODE_ENV = production.
5. Deploy. The tables are created automatically on first start. Register the username bubi first.

Render's free plan sleeps after inactivity (the first visit takes about a minute) and runs on one server,
which is what BunnyArena needs.
