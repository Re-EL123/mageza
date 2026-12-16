# MAGEZA  — South African Taxi Simulator

**▶ Play live: https://re-el123.github.io/mageza/** (GitHub Pages, auto-deploys from `main` on every push)

A playable, browser-based 3D open-world taxi driving game set in a compressed-scale
**Gauteng** built from real place geography: Katlehong, Germiston, Johannesburg CBD,
Soweto, Tembisa, Alexandra, Sandton, Pretoria, Benoni, Boksburg, Kempton Park,
Alberton and Randburg — connected by a real road **graph** (Dijkstra routing, never
straight lines through buildings). Left-hand traffic, minibus taxis, Metro Police,
petrol stations, gravel township spurs, weather and a day/night cycle.

> **Honest scope:** "GTA-level graphics" is not achievable in a free browser build.
> MAGEZA targets the best-looking *stable* browser open world: PBR-ish materials,
> soft shadows, day/night, rain/fog, instanced city (900+ buildings), traffic AI —
> at 60 fps on ordinary laptops. The other 8 provinces are architected (place/graph
> system generalises) but Gauteng is the playable release. Multiplayer is a
> **documented Durable Object room stub**, not claimed live (see below).

## Play locally (no install, no paid services)
```bash
cd mageza
python3 -m http.server 5173
# open http://localhost:5173  →  Play → drive to a yellow TAXI RANK → F
```
Requires internet once for the Three.js CDN (unpkg, free). All game assets are
procedural (no downloads). Save progress lives in `localStorage` and works offline
after first load.

## How to play
| Key | Action |
|---|---|
| W A S D / arrows | Drive / walk |
| Space | Handbrake |
| E | Enter / exit vehicle |
| F | Board passenger • drop off • choose route at rank • refuel at pump |
| C | Camera: chase → bonnet → dashboard |
| L / H / Z / X | Headlights / horn / indicators |
| M / Esc | Big map / pause |

Loop: rank → Start shift → stop next to waiting passengers (F) → follow GPS →
stop at destination (F) → fares paid by distance × satisfaction (speeding,
harsh braking and crashes cut your fare, fines and reputation). Spend earnings in
the **Garage** (Quantum → HiAce/NV350 → Corolla/Polo/Golf → Hilux/Ranger → bus/truck),
refuel at red petrol stations, repair crash damage, climb
Employee → … → Transport Company Owner.

Traffic cops: two Metro Police cars patrol and chase speeders; speed cameras on the
highway; red-light cameras at signalised intersections; fines for speeding, red
lights, overloading and dangerous driving are deducted from your wallet.

Surfaces: asphalt (full grip), **gravel spurs south/east (loose, dusty, bumpy)**,
dirt/veld, and rain (grip ↓, visibility ↓). Weather auto-cycles Highveld sun/cloud/
rain/mist. Languages at the rank: English, isiZulu, isiXhosa, Sesotho, Setswana, Afrikaans.

## Realism pass (v1.1)
- **Topography:** displaced Highveld terrain (rolling veld, Magaliesberg ridge north of
  Pretoria, West Rand rise) flattened along road corridors and damped in town centres;
  vehicles pitch on slopes and lose speed uphill; terrain vertex-coloured by height.
- **Buildings & art:** procedural facades (window grids, weather stains, doors, graffiti
  tags) with night-lit emissive windows; 46 mural walls (protea, taxi, amapiano, Jozi
  skyline… drawn in canvas), 5 highway billboards, bordered bilingual place/rank/street
  signage, speed-limit roundels.
- **Vehicles & NPCs:** GP plates, LED destination boards, side lettering (Mageza Taxi,
  Metro Police, Mzansi Freight, Ubuntu Bank), tinted glass; traffic in varied colours with
  working brake lights/indicators/headlights and terrain following; parked street cars;
  pedestrians with caps, bags, dresses, backpacks walking roadside routes.
- **Weather:** storm clouds lower/darken in rain, wet-road sheen, lightning + thunder
  (procedural audio), bigger rain streaks, dust plumes on gravel/dirt.

## Blender/BlendRelay asset pipeline (v1.8)
A detailed **hero Toyota Quantum + taxi-rank diorama** was modelled in Blender 4.5 through
the [BlendRelay MCP](https://github.com/shefq/blendrelay-mcp) (`execute_blender_python`):
extruded/bevelled body profile, tinted glass, torus tyres with spoke rims, bullbar, grille
slats, mirrors, roof TAXI sign, LED destination board, interior (dash, RHD wheel, seat rows),
rank canopy/bench/cones/signage/people, PBR materials and sun/sky lighting. Outputs in repo:
`assets/quantum-hero.glb` (1.3 MB, no textures to embed), `assets/hero-rank.png` (Cycles
reference render, now the **main-menu artwork**), `assets-src/quantum-rank.blend` +
`assets-src/build_quantum.py` (the exact MCP modelling script — re-run it in any Blender
4.5+ via BlendRelay to regenerate). In-game the hero taxi is parked at the Johannesburg CBD
rank with an oriented collider and inspector entry. OpenCode MCP config is in
`.opencode/opencode.jsonc` (repo) / `~/.config/opencode/opencode.jsonc` (global):
`blendrelay` → `uvx blendrelay-mcp mcp`; keep Blender open with the BlendRelay add-on
connected (`blendrelay.refresh`) for the agent tools to reach the scene.

## Busy streets & aware NPCs (v2.5)
Streets are busier: traffic defaults to **36 vehicles** (slider to 60) spawned near the player
and near places instead of random veld nodes, **64 walkers**, 10 township cyclists, 6-strong
rank queues, and 17+ ambient commuters at roadside stops with route hand-sign boards, arms
raised, who turn to face an approaching taxi. Drivers are aware: they keep a **following gap**
(scaled with speed, predicted player position), **give way at junctions** to crossing traffic
that will arrive first, brake for **pedestrians in the lane** and ease for cyclists, **overtake
on the right** only when the oncoming lane is verifiably clear, roll to stop lines at reds, and
give a short hoot when blocked. Pedestrians and cyclists watch vehicle paths (`threatAt` swept-
path prediction): pedestrians step clear of an approaching vehicle's line, cyclists ease off.
Waiting shift passengers face their incoming taxi and shuffle to the kerb as it approaches.

## OpenStreetMap geography (v2.6)
The map is rebuilt from real OSM data (`tools/osm_rebuild.py`, stdlib-only so it runs
anywhere; `tools/qgis_osm_rebuild.py` is the PyQGIS GUI equivalent, and
`tools/osm_pbf.py` is a minimal PBF reader):
- **Place positions** from Nominatim, affine-fitted (per region: Gauteng, KZN) into game
  coordinates anchored on the previous layout — real relative geography (Kempton Park
  south-west of Tembisa, Pretoria on its true bearing from Joburg) at the same compressed
  scale, so route distances stay game-friendly.
- **Numbered-route alignments**: motorway/trunk/primary/secondary/tertiary ways (incl.
  slip roads) fetched via Overpass for Gauteng + the KZN corridor, chained between places
  over a point-bucket graph (multi-source Dijkstra), simplified, and emitted as
  `src/osm_corridors.js`. `buildGraph` adopts these polylines as the road curves for those
  arterials (N1 spine via M1/Buccleuch/Midrand, N3 to Durban, N12, R101, R512, R59, M17,
  M5, R21…); the rest keep the modelled alignments. Data © OpenStreetMap contributors, ODbL.

## Performance pass (v2.4)
Profiling (CPU samples in-browser) showed the lag was mostly JS, not the GPU: road/height
queries rescanned every edge with fresh allocations hundreds of times per frame, and every
car/pedestrian scanned 2,500+ colliders. Roads and terrain now use a **spatial segment index**
(exact results, fallback scan only beyond 120 units), colliders use a **grid index**, the player
makes **one** road query per frame, and pedestrians check freeways at 2.5 Hz. On the render side,
whole-map instanced layers (trees, lamps, cat's-eye studs) are now **chunked into 700-unit cells**
so off-view chunks cull properly instead of submitting ~250k triangles every frame; distant
people/traffic/parked vehicles are visibility-culled, static world matrices are frozen, and an
**adaptive quality governor** sheds load on slow devices (post-FX → resolution → shadows) with a
radio-log note. Measured in a software-GL browser: ~5 fps → ~20 fps at full quality, ~43 fps
after auto-quality, submitted triangles down ~14×.

## Amateksi culture pass (v2.3)
The taxi way of life, in systems: fixed routes load at ranks where a **hi-vis queue marshal**
calls the destination and taxis **wait to fill up** — a full-load departure pays a bonus XP and
the marshal shouts if you leave with the queue still waiting (roadside passengers can still fill
seats en route). Rank passengers now form a **queue**, manifests are sized to fill the vehicle,
and onboard passengers are **visible seated figures** inside your taxi. Cash fares **pass forward
row by row** to the front-middle “taxi accountant”, who tallies them into the driver’s hand;
change rides back. Approaching their stop, passengers call **“Ngiyehla!” / “Phambili!” /
“at the robot”**, and onboard chatter covers windows, change and sharp-sharp lateness. Township
geography gets distinct street patterns as drivable spurs — **matchbox grids** (Katlehong Ext 7,
old Soweto), tight **RDP cul-de-sac loops** (Tembisa Ext 9, Umlazi), **organic informal gravel
tracks** (Alexandra) — each signed by section name, with **backyard rental shacks** densifying old
stands and **street vendors** trading along township street edges.

## Left-hand traffic, render integrity & fire-sim pipeline (v2.2)
Traffic lane offset was mirrored (it used the **right** side in Three.js right-handed XZ);
cars, bicycles and police now keep **left** via `leftOf(ux,uz)=(uz,-ux)` (`src/systems.js`,
unit-tested for all four headings), the taxi sliding door / player exit moved to the left
(kerb) side, and parked cars face their side's direction of travel. Render glitches fixed:
terrain heights were sampled 450 m off the ground mesh's world position (roads floated/buried
on slopes); all world-spanning instanced layers are `frustumCulled=false` with exact instance
counts (no disappearing buildings/trees/lamps, no identity instances stacked at the origin);
street lamps and parked cars now follow the **curved** alignments instead of straight chords;
sunny fog widened to 300–2600 m so the metro renders across the map. From the fire-sim repo:
outdoor **HDRI image-based lighting** (CC0 three.js sample HDR via PMREM, RoomEnvironment
fallback, intensity driven by time-of-day/weather; the animated sky dome stays the visible sky),
a tight **player-following shadow cascade** (135 m, 240 m in god view), 8× **anisotropic**
texture filtering, and — on High/Ultra — the pmndrs **post stack** (SSAO, subtle bloom,
procedural LUT grade, grain, vignette, ACES, SMAA; dynamic import with direct-render fallback,
direct path retained for the PiP dash-cam). Three.js upgraded 0.160 → 0.165.

## Road geometry pass (v2.1)
Roads are now **spline alignments**: long routes meander on smooth curves (terrain-flattened
along the curve), traffic/bicycles/GPS follow the same curves, and centreline heights are
**spline-smoothed** (no lumpiness on slopes). Cross-sections are **crowned** with **skirts**
(edge thickness) and **blended shoulders** falling to terrain height; surfaces use a
procedural asphalt texture (UVs along the spline), concrete freeway sections, and per-road
width variation. Junctions get asphalt **aprons**, signalised junctions get **stop lines +
zebra crossings**, freeways get **cat's-eye studs**, and gravel/local roads get **potholes**
that thump the suspension. The N2 crosses a river on a **bridge** (parapets with colliders,
pillars, water ribbon). Collision stays analytic (OBB/circle SAT) — no heavy meshes.

## Quantum accuracy pass (v2.0)
The hero Quantum was rebuilt in Blender (via BlendRelay MCP) from photographic references
(CC0/Wikimedia HiAce imagery; the linked Meshy/Sketchfab/3dmodels pages were bot-walled, so
no third-party model files were used or redistributed): true **wheel-arch cutouts** in the
body profile, longer H200-style hood, swept headlight housings with DRL strips and fog-lamp
pods, chrome grille bar + badge, black A-pillar wedges, window frames, door/sliding-rail
panel gaps, body crease line, tailgate outline, roof marker lights, shark-fin aerial, rim
lug holes, mudflaps, fuel flap and a lit instrument cluster. `assets-src/build_quantum.py`
is the regenerating script; the Cycles render is the menu artwork.

## Hero fleet (v1.9)
More Blender/BlendRelay modelling (`assets-src/build_fleet.py` → `assets-src/fleet.blend`):
a hero **sedan**, hero **bakkie** (bullbar, bed liner, tailgate lettering) and hero
**Sprinter 22** (5-window long-haul van), plus the rank diorama re-exported as
`rank-set.glb` with a **Poly Haven asphalt material** (searched/imported via the MCP asset
policy; camera-ready CC0 maps embedded in the GLB). In-game placements: sedan in Sandton,
bakkie on the Katlehong gravel spur, Sprinter at the Soweto rank, rank-set at the Northgate
Mall taxi interchange — each with oriented colliders and inspector entries. A fleet lineup
render (`assets/fleet-lineup.png`) doubles as reference art.

## Career core loop & KwaZulu-Natal (v1.7)
You now **start with very little**: no taxi of your own — you drive a rented Quantum at
**R180/shift** (deducted at shift start) until you buy your first minibus, which triggers a
small celebration and ends the rental fees. **Customisation** in the Garage: 10 paintwork
colours, rim styles (modern/chrome/steel), interior trim, fictional taxi-association
branding on the side panels, and an R8,000 sound-system upgrade (louder radio). **Passenger
relationships** persist by name — regulars (3+ trips) leave loyalty bonuses, and ~16% of
passengers are *urgent*: beat their expected time for a speed bonus. **Businesses**: buy a
spaza franchise (R85k), tavern (R250k), Soweto house (R450k, +rep/day), mall unit (R950k)
or petrol station (R1.2m) — daily takings land at midnight. **Parcel delivery jobs** (dock)
pay by distance (trucks +60%, buses +30%) with a visible crate aboard. The world keeps
running without a mission: traffic, pedestrians, weather and day cycle are autonomous.
**KwaZulu-Natal is now reachable** — Durban, Umlazi, Pietermaritzburg and Richards Bay
joined via the N3 (with a Drakensberg ridge) and N2 coastal corridor + sea; Joburg→Durban
is a playable long-haul route. The other seven provinces follow the same PLACES/graph
pattern (add nodes + places; ranks, buildings, signs and routes generate automatically).
**Multiplayer client**: deploy the Worker (see Deployment), then open
`?room=gauteng-1&ws=wss://<your-worker>.workers.dev` — your position streams to the room
and other drivers appear as blue taxis. Single-player remains the default.

## Road classification & roadside furniture (v1.6)
Every edge carries a South African route class used for rendering, speed limits and rules:
**N-routes** (N1 Ben Schoeman/Western Bypass, N3, N12, N7 — freeways w/ concrete median,
lane dashes, 120 limit), **M-routes** (M1/M2 freeways 100, M5/M11/M17 arterials),
**R-routes** (R21, R29, R101, R512, R59, R28 — double-yellow centres, 100 rural/80 urban),
local streets (60 urban) and gravel (wheel tracks, 70). Ring roads (Roodepoort, Edenvale,
Midrand, Diepsloot nodes) and off-map exits (N1 north, N3 south, N12 east, N7/R28 west,
R59 south) extend the network. Freeway rules are enforced: **minimum-speed warnings** at
<55 km/h, **pedestrians step off freeways**, and **bicycles ride local/gravel roads only**.
All signs/billboards/traffic lights/speed cameras are placed by a road-clearance search
(off the carriageway) on **physical posts with colliders**, as are lamp posts, canopy
poles and tree trunks — driving into them stops you (with damage), no more ghost signs.

## Feedback patterns & UX laws (v1.5)
Game-feel/feedback layer, aligned to applicable UX laws: **Doherty** — instant press
states, wallet count-up with floating +R/−R deltas, staged loading; **Fitts** — 54px+
dock targets, full-width inspector actions; **Hick** — grouped dock categories, one
primary action per prompt; **Peak-End** — rich trip-summary toast (fares + tip +
hot-streak bonus) and a **Level-Up banner with confetti** on career promotion;
**Goal-gradient/Zeigarnik** — route progress bar, persistent shift objective, XP-to-next
shown in HUD/banner; **loss salience** — fines/crashes get deny-shake, red hit-flash,
screen shake and wallet floaters. Juice: micro **hit-stop** + camera shake on impacts,
speed FOV kick and speed-lines, gravel rumble, engine **smoke** when damaged, fuel/
damage warnings. Social feedback: **passengers walk to the door to board** and walk away
after drop-off; **pedestrians startle at your horn**; traffic brakes and honks back.
**Hold-to-refuel channel** with progress bar (drive off = pay-per-litre partial fill).
**Gamepad support** with rumble on collisions (`navigator.getGamepads`). Reduced-motion
preferences are honoured. Variable rewards: gratitude tips at ≥88% satisfaction and a
hot-streak bonus from 3 great trips in a row (persisted).

## Vehicle realism rebuild (v1.4)
Bodies are now **extruded side-profile shells with bevelled edges** (sedan/hatch/bakkie-with-bed/
van/coach/truck-cab profiles), clearcoat paint + PMREM environment reflections, tinted glasshouses,
torus tyres with tread texture and 5-spoke rims in dark wells, lamp clusters with housings,
door seams/handles, stalk mirrors, roof rails/spoiler/shark-fin, bullbars, gradient sky dome and
road edge lines. A browser build can't literally match GTA V's scanned assets, but vehicles now
read as shaped cars/vans/bakkies rather than boxes. Honest ceiling noted in-game via settings.

## Taxi lineup (v1.3)
17 vehicles, all icon-based UI (Lucide, no emojis anywhere in-game):
Quantum 15, **HiAce Ses'fikile** 16, **NV350 Impendulo** 16, **Foton Asambe** 16 (budget diesel),
**Mercedes-Benz Sprinter** 22 and **Iveco Daily** 22 (long-distance), plus the heritage lineage —
**Zola Budd (1979, 9 seats, two-tone cream/red, round headlamps)**, **Super T "Mbokodo" (chrome
bumpers, Excalibur-style alloy hubs)**, **Siyaya Super 16 (stripped plain white)** — each with its
own side lettering, LED destination board, grille/wipers/sliding-door detailing and real seat
capacity in the taxi sim. New models also appear as NPC traffic and parked rank taxis.

## HUD & camera patterns (v1.2)
Peripheral anchoring (money/clock/weather top, speedo bottom-right, objective top-left),
**time controls by the clock** (pause/play/x2/x4 = 0/1/2/4, keys `1–4`/`T` — scales traffic,
pedestrians, signals and clock; your driving stays real-time), a **collapsible bottom-center
dock** with icon buttons + shortcut badges (`C L H F M P O W R Esc`), **click-to-inspect**
panels for vehicles, buildings, ranks, petrol, signals, cameras and pedestrians (GPS +
camera-focus actions), **hover tooltips**, a **dismissible radio-log ticker** (expand/clear,
severity colours; only fines use interruptive banners), **map data overlays**
(traffic heat, passenger demand by time-of-day, police coverage, weather wash) on both
minimap and big map, **diegetic indicators** (floating " N waiting" sprites at ranks,
a pulsing GPS beacon pillar at your destination), and **big-map click-to-snap GPS** with a
ghost ring. Cameras: chase/bonnet/dashboard plus **god-view aerial orbit** (`C` cycles) —
all chase rigs are terrain-clamped so they never clip hills — and a toggleable **PiP
dash-cam** (`P`) rendered as a secondary viewport in the corner. Settings persist.

## Architecture
```
index.html          UI shell: menu / HUD / minimap / garage / career / map / pause
styles.css          SA-themed UI
src/main.js         Game loop, player physics, taxi shifts, police/fines, weather, day/night, cameras, minimaps
src/world.js        Gauteng graph (13 places, grid + arterials + gravel), road ribbons,
                    instanced buildings/trees/lamps, ranks, petrol, traffic lights, cameras, roadblock
src/vehicles.js     11 original procedural vehicles (Quantum, HiAce, NV350, Corolla, Polo, Golf,
                    Hilux, Ranger, bus, truck, police) with steering wheels, lamps, indicators
src/systems.js      TrafficCar (left-lane graph AI), Pedestrian, procedural WebAudio
                    (engine/horn/siren + original synth radio — no copyrighted music)
src/logic.js        Pure tested logic: Dijkstra, fares, fuel, fines, satisfaction, careers
src/save.js         localStorage save (wallet/XP/vehicles/settings/position)
worker/index.js     Cloudflare Worker: /api/save (D1, server-validated) + MagezaRoom Durable Object (presence stub)
worker/schema.sql   D1 tables: players, trips, transactions
tests/logic.test.mjs  Node tests — run `npm test`
```
Physics: custom arcade vehicle model (documented trade-off vs Rapier WASM — lighter,
instant load, deterministic collisions vs building AABBs and traffic) with
surface-dependent grip, suspension bounce/roll, damage, fuel load effects.
Rapier integration point: replace `updatePlayer/collideWorld` in `src/main.js`.

## Tests (actually executed)
```bash
npm test     # route graph reachability + km, fare scaling, satisfaction, fines, careers
npm run check
```
Browser-tested by serving locally and driving a full shift (see `TESTING` notes in
the delivery report). Headless hook: `window.__mageza.getState()` in DevTools.

## Deploy
- **Live now (GitHub Pages):** https://re-el123.github.io/mageza/ — Pages is enabled on
  this repo from branch `main` (legacy branch build, no workflow file needed). Every push
  to `main` rebuilds and deploys automatically (~1 minute). Requires the repo to be public.
- **Alternative (Cloudflare Pages):** `npx wrangler pages deploy . --project-name mageza`.
2. **Worker API (optional):**
   ```bash
   npx wrangler d1 create mageza-db   # paste database_id into wrangler.toml, uncomment bindings
   npx wrangler d1 execute mageza-db --file=worker/schema.sql
   npx wrangler deploy
   ```
3. **GitHub:** `git init && git add . && git commit -m "MAGEZA v1" && git remote add origin <your-repo> && git push`
   (then connect the repo to Pages for auto-deploys.)

**Exact action needed from the account owner:** run `wrangler login` / create the
Pages project — deployment credentials can't be invented by the build. Everything
else (site, worker code, schema) is ready to deploy as-is.

## Multiplayer status (honest)
`worker/index.js` includes `MagezaRoom` (WebSocket presence/position relay) ready to
bind. The shipped client is **single-player**; multiplayer is *not* claimed complete
until multiple real clients are tested against a deployed room. Next steps: bind
ROOM in wrangler.toml, add `?room=` join + remote vehicle interpolation in `src/main.js`.

## Limitations & roadmap
- 1 province playable (Gauteng core); 8 more planned via the same PLACES/graph pipeline
  (add nodes + districts in `src/world.js`, chunk streaming per province).
- Compressed geography (~12×): Joburg→Pretoria is a 2-minute drive by design for browser play.
- No paid APIs/assets/DB/hosting anywhere. Three.js via unpkg CDN; map layout derived
  from OpenStreetMap geography (ODbL attribution in-game).
- Next: Rapier physics, OSM tile-accurate roads via Overpass→GeoJSON pipeline
  (documented in world.js), interiors, more ranks, convoy/multiplayer, controller support.
