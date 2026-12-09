# Mentrex Virtual Office

A browser-based pixel-art workplace with real-time movement, presence, nearby, direct, and room chat, desks, and shared whiteboards.

## Start the office

Requires Node.js 22 or newer. The app has no external packages.

```sh
npm start
```

Use `npm run dev` for automatic restarts while editing. Open [localhost:3000](http://localhost:3000) and join with a display name and avatar. Open a second browser or private window to test as another player. On a second device on the same Wi-Fi, open the host computer’s LAN address on port 3000. Allow incoming traffic on that port if your firewall prompts you.

## Production

```sh
npm run build
node dist/server.js
```

`npm start` also serves the source directly. For an internet demo, use one always-running Node service with support for streaming HTTP responses. The app listens on `0.0.0.0` and honors `PORT`. Configure any proxy to stream `/events` without buffering. Keep a single server instance for the demo. The app supports display names without accounts. Presence, chat, and whiteboards are temporary.

You can also build and run the production container:

```sh
docker build -t mentrex-workspace .
docker run --rm -p 3000:3000 mentrex-workspace
```

## Deploy to Render

Push `main` to GitHub, then connect the repository as a Blueprint in the [Render dashboard](https://dashboard.render.com/). The included `render.yaml` builds the Dockerfile, checks `/health`, and uses a Free web service in Singapore. Share the service URL with your teammate and join under separate names. Free services can sleep when idle, so open the demo before the test.

## Live demo

1. Join as two players. Use WASD or arrow keys to walk in from the entrance. Walk against a wall or desk to demonstrate collision.
2. Approach the second player. Press **Enter** and send a **Nearby** message. It appears above your avatar. Click a nearby teammate’s avatar or choose them in the chat audience menu to send a direct message. Walk apart while staying in the same room and try again.
3. Enter the meeting room through the hangout. Switch to **This room** to message its occupants.
4. Use **E** beside a chair to sit. Press **E** again or move to stand. Near the meeting room whiteboard, use **E** to open its shared notes.
5. Change availability and confirm the avatar indicator updates on both screens. Leave the office to confirm the avatar disappears.

**Enter** opens chat, **Esc** closes it, and the **+** and **−** controls in the office menu zoom the map. When zoomed in, the camera follows your avatar.

## Meeting room

Walk in and select **Join voice**. Each player grants microphone permission for their own browser. Use the camera and mute controls during the call. The call ends for a player when they leave the room or disconnect. At most six players can join one call.

Any occupant can lock an open room. The player who locked it can unlock it, and leaving or disconnecting releases the lock automatically. Existing occupants can still walk out. Sound effects can be muted from the office menu.

Voice and video use WebRTC in an HTTPS browser (localhost also works). If a direct connection fails, the office server relays audio and sends lower-rate camera frames. A TURN relay can preserve full WebRTC video on restrictive networks. Set `MEETING_ICE_SERVERS` on the server to a JSON array of WebRTC ICE server objects to supply your relay. That configuration is returned to participants' browsers, so use browser-scoped relay credentials.

## Nearby calls and workstations

Click a nearby avatar to message them or invite them to a private huddle. Once they accept, both players can join voice or enable their cameras in place. The huddle ends if someone leaves the call or disconnects.

Press **E** near a laptop chair to start working. Working uses energy and triggers a typing indicator. At low energy, the avatar looks sleepy. Coffee from the kitchen restores up to 35 energy, and sitting in the hangout slowly restores energy. The bathroom locks while occupied and plays a flush as its occupant walks out. Doors swing open on approach and close after the doorway clears. Sound effects can be turned off in the office menu.

## Layout and implementation

- `public/office.js` contains the shared floor plan, obstacles, doorways, and interaction points.
- `public/art.js` draws original Canvas pixel art. No external art is bundled.
- `public/app.js` handles movement prediction, remote interpolation, camera, and controls.
- `server.js` owns movement, presence, seating, and chat audiences. Transport currently uses JSON requests and Server-Sent Events. Meeting-room calls use WebRTC with scoped signaling over the existing transport. Socket.IO is pending.

The map connects the south entrance to the hangout. The hangout leads east to the meeting room and north to a shared passage between the two workspaces. The passage also connects to the kitchen, which leads to the toilet. The layout uses estimated dimensions, and the kitchen and toilet fixtures are inferred. Confirm room and furniture placement against the physical office before the final demo.

Run `npm run lint` for JavaScript syntax checks and `npm test` for the map and server-level multiplayer checks.

### Verification checklist

- [x] Map routes, walls, furniture collisions, and reachable interactions
- [x] Server-level movement, message audiences, reconnect, and concurrent whiteboard edits
- [x] JavaScript syntax checks and production build
- [ ] Live two-browser demo, including chair occupancy and availability indicators
- [ ] Visual comparison against the original floor plan and office photos
- [ ] Socket.IO transport
