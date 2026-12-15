# Mentrex Virtual Office

A multiplayer 3D office with a Blender environment, real-time movement, chat, desks, shared whiteboards and WebRTC calls.

## Explore the office

The camera follows your character when you join. Press **C** for first person and **V** for the floor plan. Drag to look around and move with WASD, arrow keys or touch controls. Hold **Shift** to run. The office menu offers top-down and zoom controls in the floor plan. **Photorealistic** is the default. It refines the lighting while you stand still. Choose **Real-time** for continuous movement, **Performance** for a smaller scene, or **Blender Cycles Ultra** for a still rendered by your local Blender installation. Open the office menu to change exposure, texture size, sampling and resolution. Your browser remembers these choices. Try `/?quality=ultra`, `/?quality=high`, `/?quality=balanced` or `/?quality=cycles` for a temporary override.

See the [rendering guide](RENDERING.md) for Blender export commands, measured performance and limitations. Open the [comparison viewer](blender/comparison/index.html) locally to compare the previous website, Real-time, Photorealistic and Blender Cycles.

Choose **Customize avatar** before joining or from the office menu. Select a character, drag to rotate the preview, and choose **Face** to zoom. Customize the clothing colors and pattern, shoes, skin tone, hair color, glasses and build. Eli has fixed glasses. The editor stores these choices in this browser and shares them with connected players.

Press **E** near a desk or the coffee machine in either walking view for a close view of the activity. Press **F** near someone to wave. Movement interrupts a coffee break.

Press **E** at a whiteboard. People in the same room see your draft [on the board](blender/WebBoard.png) as you type. Save to keep the note for the current server session or close to discard the draft. If two people write at once, the room sees the latest draft and each editor keeps their own text.

Open [Mentrex.blend](blender/Mentrex.blend) in Blender 5.1. Play **Mentrex | A working day** from frame 1 for a 16-second sequence at 24 fps. Camera cuts show [work](blender/Working.png), [typing](blender/Typing.png), [pickup](blender/Brew.png), [coffee](blender/Coffee.png), [a greeting](blender/Wave.png) and walking. In **Mentrex | Interior**, use the timeline to switch cameras. Frames [1](blender/East.png), [2](blender/West.png), [3](blender/Cafe.png), [4](blender/Meeting.png) and [5](blender/Washroom.png) show the east studio, west studio, café, meeting room and washroom. Select **Mentrex | Studio** for the [open-roof overview](blender/Overview.png). The scenes share furniture collections.

The browser loads an exported snapshot. Regenerate all matching streams together using the [export instructions](RENDERING.md#regenerating-the-office). The office exporter adds the entrance backdrop for the follow camera in memory. The `--bake` option traces short-range occlusion for furniture and fittings. For a door-only change, run the office exporter with `-- --doors-only` and regenerate the ray geometry if a glass partition changed. The six movable leaves are exported in their closed pose with fixed glass partitions in a separate range. Keep the pivot coordinates in `doorLeaves` and the exporter's panel centres aligned when changing the openings. The character exporter samples walk and run actions from Blender and generates activity clips with the pose functions in `blender/export_motion.py`. Timeline-only edits to the activity shots do not change those functions. Reload the site or rebuild an existing production copy. Update `public/office.js` separately when moving solid furniture, chairs, doors or interaction points. The conversion uses 30 map units per metre and maps Blender X and Y to (288 + 30X, 337 − 30Y). Keep the numbered collections and the material names for the exporter. Real-time and Photorealistic use Three.js with Cycles lighting, a second UV channel, HDR reflections and a sampled Blender colour transform.

The office uses [Poly Haven's CC0 assets](https://polyhaven.com/license), including [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01), [Wood Table 001](https://polyhaven.com/a/wood_table_001), [Brown Leather](https://polyhaven.com/a/brown_leather), [Rectangular Parquet](https://polyhaven.com/a/rectangular_parquet) and [Potted Plant 02](https://polyhaven.com/a/potted_plant_02). Textures are packed into the Blender file and the web materials are served locally.

Additional CC0 models include the [rigged character](https://grab3d.com/models/characters/man-in-t-shirt/), [coffee machine](https://grab3d.com/models/food/coffee-machine/) and [toilet](https://grab3d.com/models/furniture/toilet/) from Grab3D and [Book Encyclopedia Set 01](https://polyhaven.com/a/book_encyclopedia_set_01) from Poly Haven. The Blender scene adds the cup, finger controls, modified skin weights and staged activities. The website uses a smaller character mesh, dual-quaternion skinning and a reflection pass for the washroom mirror.

The web character editor also uses the rigged CC0 [knit sweater](https://grab3d.com/models/characters/woman-in-sweater/), [business suit](https://grab3d.com/models/characters/business-woman/) and [teacher](https://grab3d.com/models/characters/teacher/) models from Grab3D. Web assets are included in `public/avatars`. To regenerate them, save the rigged GLBs as `woman-in-sweater.glb`, `business-woman.glb` and `teacher.glb` in one folder and supply its path to the cast exporter. Use background Blender for the import. After changing furniture, regenerate the contact lighting in a Python environment with NumPy, SciPy and embreex installed.

```sh
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/export_cast.py -- path/to/models
python blender/bake_light.py
```

## Start the office

Requires Node.js 22 or newer. Three.js is bundled locally. The server needs no package installation.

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
- `public/art.js` coordinates Three.js room rendering, lighting, doors, character animation and WebGL and Canvas fallbacks. `public/three-office.js` loads the PBR materials and `public/path-trace.js` refines lighting in Photorealistic mode. `cycles.js` and `blender/render_web.py` render stationary views for the local Cycles option.
- `public/motion.js` loads the character, blends activities and applies appearance choices.
- `public/app.js` handles movement prediction, remote interpolation, camera, and controls.
- `server.js` owns movement, presence, seating, and chat audiences. Transport currently uses JSON requests and Server-Sent Events. Meeting-room calls use WebRTC with scoped signaling over the existing transport. Socket.IO is pending.

The map connects the south entrance to the hangout. The hangout leads east to the meeting room and north to a shared passage between the two workspaces. The passage also connects to the kitchen, which leads to the toilet. The layout uses estimated dimensions, and the kitchen and toilet fixtures are inferred. Confirm room and furniture placement against the physical office before the final demo.

Run `npm run lint` for JavaScript syntax checks and `npm test` for the map and server-level multiplayer checks.

### Verification checklist

- [x] Map routes, walls, furniture collisions, and reachable interactions
- [x] Server-level movement, message audiences, reconnect, and concurrent whiteboard edits
- [x] JavaScript syntax checks and production build
- [ ] Live two-browser demo, including chair occupancy and availability indicators
- [x] Visual comparison against the project floor plan, office photos and walkthroughs
- [ ] Socket.IO transport
