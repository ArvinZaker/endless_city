# Endless City

An endless, isometric city at night, drawn in bronze and copper. You drag to wander, scroll to zoom, and it keeps drifting on its own if you let it. Every seed is a different city, and the city is never "loaded": each block is worked out from a hash of its position the moment it comes into view, so you can walk forever in any direction and always come back to the same streets.

Open `index.html` in a browser. Nothing to install, nothing to build. It needs WebGL2.

`?seed=7` picks another city. `?wallpaper` opens straight into wallpaper mode (see Settings). `B` toggles build mode, `R` rotates what you are placing.

This file is the story of how it was made and why it looks the way it does. If you want to change something, read the part about it first: most rules here exist because the obvious version looked wrong.

---

## The scale

One cell is about 15 metres. A block is 10 cells: an 8 by 8 interior with a two-cell avenue running along each side. Everything is measured against that, which is why the road types below have the widths they do:

| Kind | Width | What you see |
|---|---|---|
| Alley | about 4 m | A thin strip of asphalt between buildings. No kerb, no markings. |
| Street | one cell, about 15 m | A 9 m roadway, light-coloured pavements, parked cars on both sides, a dashed centre line. |
| Avenue | two cells, about 30 m | Two lanes each way, pavements, a bus lane (red) or bike lane (green) on some. |
| Boulevard | four cells, about 60 m | An avenue with a planted median, plus a tree-lined promenade with benches taken from the blocks on either side. |
| Highway | two cells, plus a verge | Two carriageways split by a concrete barrier; see below. |

Pavements are pale on purpose. At night, in a warm palette, a dark pavement just reads as more road.

## How it is drawn

Everything on screen is a sprite. Each cell is drawn once with the 2D canvas (the walls, the windows, the little rooftop pools) and copied into one big texture atlas on the GPU. After that, a frame is a single instanced draw call in painter order: back to front, a diagonal at a time. Cars, ships, trains and pedestrians are small sprites emitted into the same list, in the cell that holds their front end, so a tower in front of a car hides it properly.

This replaced an earlier version that kept one canvas per cell. That one flickered when you moved, because cells were rebuilt on the main thread while you were looking at them. With the atlas there is nothing to rebuild on screen: if a sprite is not ready yet a flat tile of the right ground colour holds its place, and it is swapped in a frame or two later. When the atlas fills up, the oldest layer is wiped and its cells quietly rebuild when they are needed again.

Zooming never redraws anything. Sprite detail follows the zoom level in steps and is capped so that what is in view always fits in memory.

## Streets that end

Some blocks hold a cul-de-sac: a short street off an avenue ending in a turning circle with a tree in the middle, and houses all round it. A street that runs into open water never stops at a bare kerb: where it ends at a crossing on the shore, the crossing turns into a seawalk with benches and planters, or a small beach. Cars on a cul-de-sac drive in along one lane, round the turning circle and out along the other.

## Longer blocks

Now and then an avenue dissolves between two blocks of ordinary land and the two become one block, 18 by 8 cells or 8 by 18, cut by its own one-cell streets. Only every second avenue can dissolve, so a block never merges twice. An avenue that carries a highway, a metro line, a boulevard or a subway never dissolves, and neither does one next to a highway or metro crossing. Where the cross avenue has dissolved on both sides, the crossing is plain avenue.

## The towers

Plans are modules. A building is a plan (a footprint with heights per cell) plus a small kit of ornaments chosen at random for each cell, so two towers of the same style are rarely the same tower.

Plans: block, art deco, H-shaped, setback with a mast (Empire State), deco crown and needle (Chrysler), bundled tubes (Willis), tapering shaft, slab with wings, cross, terraces, spiral, twin towers with a sky bridge, podium and tower, courtyard block, row houses (terraces with pitched roofs and chimneys), neoclassical hall, gothic cathedral.

Ornaments: crenellated parapets, corner turrets with spires, crow-stepped gables, buttresses, stone bands, awnings, balconies, fire escapes, bay windows, stoops. On the roof: water tanks, air-conditioning units, antennas with a red lamp, pools, roof gardens, pinnacles, pitched roofs.

The mood is meant to be old Gotham: lots of verticals, pinnacles and crowns, copper light in the windows.

## Highways

A few avenues carry an expressway. Rules we settled on:

- **Nothing underneath.** A highway does not sit on a street. Under a viaduct there is grass; a sunken highway has no ground at all.
- **Raised or sunken.** Some are viaducts on piers. Others are cut-and-cover trenches like the expressways of American cities, with a retaining wall and a fence along the rim. A sunken run never crosses another highway.
- **They end gracefully.** Every run needs at least three dry blocks, and its deck eases down to street level over about seven cells, so it simply becomes an avenue again. It never stops in mid-air.
- **Buffers.** Beside a highway there is a service road, then a green verge, then low sheds, supermarkets and car parks. Nobody puts a tower next to a motorway.
- **Interchanges are rare and spaced out.** A diamond (the simple kind, with an avenue) appears at most every third crossing. Each ramp is drawn the way a driver meets it: it climbs in the verge over about 3 cells, slides in beside the deck, runs along the outer lane as a parallel acceleration lane (the deck's edge barrier opens along it), and tapers away into that lane, about 12 cells in all. A ramp is a one-lane deck with low concrete parapets on both edges and pier bents with cross-heads under it, like the viaduct. Off-ramps are the same shape travelled the other way. Cars carry on along the lane. Traffic lights sit where the ramps meet the avenue. Where two highways cross there is a cloverleaf: a loop in each quarter and a direct ramp for right turns, one highway lifted above the other.

## The metro

A raised line, a sky-train, on a few avenues.

- Lines **never cross**. At most one line ends at another, which makes a three-way junction.
- A line **always ends in a station**, with a buffer stop on the track. It only runs where the whole stretch is ordinary street, so it can never run off into a park or a lake.
- It keeps off any stretch where a highway crosses.
- Frontage along a metro avenue is kept low and there is a green verge, so you can see the viaduct and the trains.
- Stations have a platform, glass walls, pillars and a canopy. Trains are pale with a row of lit windows.
- Some avenues also have subway entrances on the pavement, a stair hood with a green lamp.

## Bridges

Bridges only cross large lakes (at least two blocks of open water), on every third avenue. They climb from each shore, stand high enough for ships to sail under, and come in five kinds: beam, truss, arch, cable-stayed and suspension, picked by the length of the span. Two bridges never cross each other.

Ships are cut into one slice per cell and each slice is painted in its own cell's turn, which is what lets a deck hide the part of a hull that is beneath it.

## Traffic

Cars on avenues drive on their own. Each one rolls at lane speed, brakes to the stop line of a signalled crossing if the light is not green when it gets there, waits, and moves off again, while the cars behind it queue up close. Nothing is simulated: a car's position is a pure function of time. We walk the last few stop lines it passed and delay it by each red it met. A car that has waited leaves exactly when the light turns green, so its past is forgotten after a stop and a short look back is exact. Every crossing has its own light phase, so the lights are not all alike. This is what lets the city run at any moment you jump to, with no state.

Streets, alleys and ramps have their own quieter traffic. Cars on the ramps drive along the ramp and on into the outer lane of the highway.

Pedestrians walk the pavements the same way. At a signalled crossing they wait at the kerb and cross with the green. Where there is no signal they just walk on.

The fleet follows real roads: mostly white, black, silver and grey, a few blue and red, yellow taxis (more of them downtown), plus SUVs, box trucks, buses and semis.

**Traffic lights** only stand where four roads meet, one pole at each corner with a three-lamp head, taller on boulevards. A three-way, a bend or a dead end has none.

## Water

Where an avenue runs along a lake, it often stops being a road: it becomes a promenade (pale paving, tree planters, benches, flower beds, a rail), or a beach. The beaches have a promenade behind them, then sand with umbrellas, towels, loungers, lifeguard towers, palms and volleyball courts with a net and four players. Ports have stacked containers and cranes.

## Settings

The button in the top bar opens them. They are remembered in the browser.

- **Detail** and **sharpness** trade looks for speed on a weak GPU.
- **Auto-scroll speed**.
- Switches for traffic, traffic lights, pedestrians, ships, trains and birds.
- **Full screen.**
- **Wallpaper mode** goes full screen, hides every control, and keeps the city drifting. Esc leaves it.

## Build mode

`Build` opens an editor: place a tower in any style and size, paint tiles (road, park, plaza, water, beach, courts, benches), erase, undo, and export or import your changes as a file. Edits are saved per seed in the browser.

## The files

- `js/core.js` shared state, random numbers, palettes, settings
- `js/layout.js` what is where: blocks, themes, plans, roads, bridges, highways, interchanges, subway
- `js/metro.js` the metro rules
- `js/gl.js` the GPU: atlas and the one draw call
- `js/sprites.js` how a cell is drawn, including the ornaments
- `js/actors.js` cars, ships, trains, people, lights
- `js/editor.js` build mode
- `js/main.js` the frame loop, camera, input, settings panel

## What is not done

- Block size is 8 or 18 cells and only along one axis at a time; avenue spacing is still a fixed 10-cell grid, so a block is never 18 by 18 and the long blocks never touch a highway, metro or boulevard.
- Cars follow the car ahead only when queuing at a light; there is no overtaking, no turning and no accidents.
- Birds are drawn on a flat overlay (a few small flapping silhouettes), not as models. three.js is in the repo for offline renders of 3D models into pictures; this city draws its own sprites with WebGL2, so it does not use it at runtime.
