# Mentrex office rendering

Run `npm start` and join on localhost. Open the office menu (⋯) to change settings. Previous choices persist in the current browser.

| Mode | What you see |
| --- | --- |
| Photorealistic (default) | Three.js while moving. Stand still for 420 ms to start hybrid GPU tracing. |
| Real-time | Three.js with baked Cycles lighting and live reflections. |
| Blender Cycles Ultra | Local Blender renders the office after 850 ms at rest. Moving returns to the interactive renderer. |
| Performance | Smaller WebGL scene with a Canvas fallback. |

The two progressive modes offer 8 or 32 samples for previews and 128, 256, 512, 1024 or 2048 samples for final images. Choose 8–16 bounces and use the EV slider to adjust exposure relative to the source. Auto adapts to the viewport and hardware. Manual resolution sets the long edge to 1920, 2560 or 3840 pixels, with the current aspect ratio and an 8,294,400 pixel limit. The menu displays actual dimensions and flags a limit. The browser scales the buffer to fit your screen. Maximum settings can take minutes or longer. Check the progress under the resolution control.

### Local Cycles

Keep `blender/Mentrex.blend`, `render_web.py` and `vestibule.py` together. The production build also finds this folder alongside `dist`. The supplied Docker image runs the browser modes only. Set `MENTREX_SCENE_DIR` for a different folder and `MENTREX_BLENDER` for a different executable. Windows defaults to the standard Blender 5.1 installation. Other platforms use `blender` on PATH. `MENTREX_CYCLES=off` disables the worker. Use `cpu` or `gpu` to override automatic device selection.

- `cycles.js` accepts bounded camera, door, texture, exposure, lens and quality parameters on loopback. Each render uses a separate background Blender process, with automatic script execution disabled. It loads the saved interior and uses its lights, shader graphs and colour management. It renders the original glass and hardware at the live hinge angles. Use the focus distance and aperture controls for optical depth of field.
- A 4-sample preview precedes the full image. Both use OpenImageDenoise. The browser receives PNGs and uses scene depth to composite players and live board text. Players and writing do not appear in the Cycles reflections or cast Cycles shadows. Glass cannot refract these live layers. The static render captures the saved fan position. Use Real-time or Photorealistic for continuous fan motion. See the [web entrance with Cycles enabled](blender/WebCycles.png).
- One job runs at a time. Moving or pressing **Pause Cycles** cancels it. The worker keeps up to 96 MiB of results in memory and invalidates them for camera, door, settings and scene file changes. After changing texture files, restart the server.
- Local NVIDIA memory counters update while the menu is open. They describe the first GPU across the system. The separate browser estimate covers maps and render targets and excludes driver overhead. The worker checks headroom, selects a supported [Cycles device](https://docs.blender.org/manual/en/latest/render/cycles/gpu_rendering.html) and retries failed GPU work on the CPU. Other adapters may lack memory counters.
- This is a local still-image service. Interactive remote rendering would need a dedicated GPU worker per view, authenticated sessions, isolation, video encoding and a low-latency transport. It would also have to synchronize the character rigs and live interactions. The present workflow keeps movement local and sends no scene data to a cloud service.

## Visual comparison

Open [the local comparison viewer](blender/comparison/index.html) in a browser. Select two captures and drag the divider. The files stay outside the production website.

| View | Previous web | Real-time | Photorealistic, 128 samples |
| --- | ---: | ---: | ---: |
| Workspace | 35.24 | 20.04 | 19.47 |
| Café | 28.43 | 17.18 | 16.55 |
| Coffee machine | 25.24 | 11.46 | 10.06 |
| Washroom | 27.91 | 13.92 | 11.74 |
| Mean | 29.21 | 15.65 | 14.46 |

Values are mean absolute errors across the RGB channels of each 896 × 560 PNG relative to the corresponding Cycles image. Each channel ranges from 0 to 255. The previous capture used Ultra at commit `6f0b0ac`. Both renderers use the same four first-person locations, yaw, pitch, 47/30 metre eye height, horizontal focal length of 0.47 times image width and the original interior light setup. The references use nine denoised Cycles samples and five bounces. The fan phase can change between captures.

All four views improved on this measure. The geometry lines up at the desktops, whiteboard, coffee counter and partitions. The web parquet has sharper, higher contrast grain. The café and desk wood still look a little darker and warmer. Reflected highlights, tile grout, the mirror and fine upholstery shadows vary. The browser has a live coffee cup and filtered laptop displays. Cycles denoising also smooths detail. The metric combines these effects and cannot establish perceptual equivalence. The 128-sample browser mode reduced the error relative to Real-time in all four views. The raw [Cycles Ultra workspace image](blender/comparison/backend-desk.png) with 8 samples and 8 bounces scored 2.16, and [the same job with 4K maps](blender/comparison/backend4k-desk.png) scored 2.28. The [128-sample job](blender/comparison/final-desk.png) with 12 bounces scored 2.13 and took 157 seconds on CPU under load. The Cycles server scores exclude the multiplayer overlays. The reference uses the original maps.

## Performance on the test computer

Headless Chromium 145 using ANGLE D3D11 on a GeForce RTX 2050, 1920 × 1080 CSS pixels, local Node server. One avatar moved along the same route for 50 warm-up frames and 150 measured frames. These are individual runs under local load, with the frame rate limited by the browser.

| Mode | Previous FPS | Current moving FPS | Moving buffer | Stationary buffer |
| --- | ---: | ---: | --- | --- |
| Performance | 142 | 144 | 1430 × 804 | 1430 × 804 |
| Real-time | 129 | 108 | 2400 × 1350 | 2400 × 1350 |
| Photorealistic | 67 | 86 | 2781 × 1564 | 3840 × 2160 |

The new path reserves the full 4K buffer for stationary views on this route. Full HD, 2K and 4K each completed a full-resolution tracing pass without WebGL errors. The comparison captures used Auto. Testing at 2048 selected the 32-bit accumulation targets on this GPU. Convergence at 2048 samples in 4K was not timed. The local 896 × 560 Cycles workspace test took 14.3 s on CPU at 8 samples, with a cached repeat in 14 ms. With 4K maps it took 15.6 s and 17 ms respectively.

Validation also covered the two-player UI, outfit changes, chat, floor plan, crossing the entrance both ways, sample resets on motion and exposure changes, preference persistence, a fresh Performance load without Three.js, and WebGL 1 fallback. Mobile hardware and Safari were not benchmarked.

## Rendering pipeline

The original website used a custom WebGL renderer with packed positions, vertex lighting, four repeating materials, display-referred reflection images and an overhead shadow map. glTF was absent from the live path. The compact file omitted scanned prop UVs, most shader parameters, scene-linear lighting and the Blender view transform. Increasing pixel count alone could not restore those.

- `public/three-office.js` uses Three.js r187 on the existing WebGL 2 context. Perspective projection and depth match the animated passes. Material ranges and spatial batches allow frustum culling. `public/art.js` keeps the existing camera, depth cache, mirrors, doors, characters, cutaway, compact WebGL path and Canvas fallback. The runtime uses the matching mesh streams. [Mentrex.glb](blender/Mentrex.glb) is a separate interchange export.
- The primary stream retains the project's 1/32 map-unit quantization. `surfaces.bin` carries material ranges and nine sets of original scan UVs. `principled.bin` carries per-face shader identifiers, projected coordinates and material parameters including emission, metallic, roughness and coat. Colour maps use sRGB decoding. All data textures are linear. The local library uses matching 2K Poly Haven scans for wood, parquet and leather plus the packed 1K or 2K prop originals. OpenGL normal XY and roughness share a map. Six packed metallic channels are extracted separately. Normal relief approximates bump detail. The source uses constant emissions and no separate image AO pass for these materials.
- The 2048² Cycles lightmap stores direct and indirect diffuse irradiance on 3,345 padded charts covering 6,394 large triangles. The shader replaces approximate diffuse lighting on those faces. Fine geometry keeps vertex occlusion and floor and desk contacts. The colour bake samples noise and ramp materials on the secondary charts. The receiver uses world-space coordinates, so object-space noise and exact box projections can vary. Material-specific multiply factors and roughness remapping come from Blender. Glass retains live alpha, etched film, Fresnel reflections and depth-tested moving frames.
- The scene has no source HDRI. Four scene-linear Cycles panoramas are log-encoded for reflections. `view.bin` contains a logarithmically sampled 48³ Blender OCIO transform with AgX Medium High Contrast at −0.65 EV. Raw shaders handle display conversion directly to avoid a second tone map. Small fittings and live characters retain display-space shading. The 2048 shadow map, mirror pass, screen-space contact occlusion, floor reflections, subtle glow, sharpening and supersampling complement the bake.
- `public/path-trace.js` traverses a precomputed BVH of 170,556 triangle and glass primitives. It samples 51 area lights, combines area and hemisphere sampling, traces visibility rays, samples rough GGX reflections and diffuse paths and models thin glass. Russian roulette bounds long paths. It traces up to the selected bounce limit and averages linear radiance in two floating-point targets. For more than 512 samples it requests 32-bit storage if linear float filtering is available. Otherwise it uses 16-bit storage, with lower precision at high counts.
- Auto uses up to about 128,000 ray pixels per pass. Manual resolutions trace every output pixel. Strips of up to 48,000 pixels keep work per frame bounded. Only complete passes are displayed. Edge-aware filtering and material agreement govern blending with the full-resolution raster primary. The shader mixes independent lighting estimates to avoid adding the full baked diffuse contribution twice. The ray scene approximates scan colours, omits fine trim and moving players, simplifies door intersections and caps traversal. Camera, resolution, doors, player state, board text, light and quality changes invalidate accumulation. Use Cycles for the original shader evaluations and optical effects.
- The installed GPU exposed WebGPU. The [Three.js WebGPU renderer](https://threejs.org/docs/pages/WebGPURenderer.html) would require porting the GLSL shaders and replacing the shared WebGL framebuffer pipeline. [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer) 0.0.31 accepts Three.js r187, but its standard material path cannot directly evaluate this project's raw shaders and dynamic passes. The custom WebGL 2 tracer keeps those passes. If floating-point render targets are unavailable the menu reports a real-time fallback.
- Mipmaps, anisotropic filtering up to 8×, three concurrent material jobs, HTTP validators, on-demand ray data, device and motion pixel budgets and cached backgrounds bound work. The original JPEGs and compressed binary streams avoid a second lossy transcode and a new decoder dependency. KTX2, Draco and Meshopt are not used. For lower memory use, start directly with `/?quality=balanced`. Switching modes in the same session retains previously decoded assets for reuse.

## Source textures and avatars

The standard library ships in `public/pbr`. The **Wood and leather maps** selector also offers native-resolution Poly Haven scans when all twelve files exist for that size. The repository and Docker image include the 4K set in `blender/textures/4k`. The optional 8K set stays local. To regenerate the scans, use separate cache directories for each size.

```sh
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/export_textures.py -- cache/4k --4k
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/export_textures.py -- cache/8k --8k
```

Reload the web page to discover new sets. The 8K option requires available original maps and sufficient GPU memory. Twelve RGBA 8K textures with mipmaps alone can use 4 GiB. The 8K path was not exercised on the 4 GiB laptop GPU. Prop maps retain the available source sizes. No synthetic enlargement is used.

The [close-up jersey avatar](blender/WebWave.png) uses original geometry, a separate 2K roughness map, fabric sheen and a revised shoulder and elbow path for waving. Other avatars retain their existing meshes. Skin shading approximates light scattering. The [whiteboard](blender/WebBoard.png) uses a separate depth-tested text layer that updates while editing.

## Regenerating the office

Use Blender 5.1 with the original saved scene and run from the repository root. These background commands write derived assets only. Never save a temporary receiver or probe scene over the original. Keep numbered collections, material names, scene names and object pivots intact. Regenerate all related streams before rebuilding, since they share triangle order.

```sh
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/export_web.py -- --bake
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/export_studio.py -- --glb
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/export_textures.py -- path/to/texture-cache
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/bake_gi.py
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/bake_finishes.py
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/export_probes.py -- --hdr
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/export_probes.py
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/export_detail.py
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/export_motion.py
python blender/export_bvh.py
python blender/bake_light.py
npm run lint
npm test
npm run build
```

The standalone Python scripts require NumPy, SciPy and embreex. The texture exporter downloads matching Poly Haven assets and verifies their checksums. See the [asset credits](README.md#explore-the-office). The optional GLB contains 607 meshes, 62 materials and five cameras. Standard glTF cannot represent these area lamps, procedural node networks or the web-specific UV stream. `public/studio.json` records the original matrices, light parameters, cameras, world settings, material nodes and image names. `public/palette.json` maps exported shader IDs back to names. The lightmap and procedural bakes are separate resources for the packed web mesh. Following changes to node graphs, inspect the metadata and extend the bake for new node types. See [Cycles baking](https://docs.blender.org/manual/en/latest/render/cycles/baking.html).

### Developer tools

The committed Three.js module contains its MIT license. To rebuild it or regenerate comparison captures, install the optional tools in a separate directory. Replace `TOOLS` with that directory throughout.

```sh
npm install --prefix TOOLS three@0.187.0 esbuild@0.27.3 playwright-core@1.58.2 pngjs@7.0.0
node scripts/bundle-three.mjs TOOLS
node TOOLS/node_modules/playwright-core/cli.js install chromium
blender --background blender/Mentrex.blend --python-exit-code 1 --python blender/render_reference.py
node scripts/compare-office.mjs TOOLS
```

The comparison script writes the Real-time and Photorealistic PNGs, checks sample counts and WebGL errors, and prints the new RGB errors. It leaves the previous web captures intact. Update the score table and viewer after changing the reference scene.
