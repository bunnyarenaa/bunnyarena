# BunnyArena

Requires Node.js 20 or newer and a desktop browser.

    npm install
    npm start

Open http://localhost:3000. To test multiplayer, open two windows side by side.
Friends on the same network use http://YOUR-LOCAL-IP:3000 (allow port 3000 in your firewall).
Change the port with the PORT environment variable.

Controls: WASD move, hold Space to bunny hop (strafe and turn for speed), left click attack, right click scope,
C crouch, R reload, 1 AWP, 3 bayonet, Esc frees the mouse.

## Layout
- server/index.js: players, ammo, cooldowns, movement limits, lag-compensated hit detection
- shared/config.js: tuning values used by both sides
- src/main.js: rendering, input, HUD, networking
- src/models.js: AWP, bayonet and player geometry
- src/world.js: sky, lighting, shadows, arena scenery
- index.html: HUD and menu

The server runs Vite in development mode. For public internet hosting, add a production build first.

## Accounts and modes
Custom AWP shot sound: put awp.mp3, awp.ogg or awp.wav in public/sounds.

Accounts are stored in ~/.bunnyarena/bunnyarena.db (set DATA_DIR to move it). To test two players on one computer, use a normal and a private window.
In HvH, press Right Shift for the cheat menu and V for third person. The sessions cookie is sent over plain HTTP, so add HTTPS before hosting publicly.
