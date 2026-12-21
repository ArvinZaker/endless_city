# Endless City

An endless, isometric city at night, drawn in bronze and copper. You drag to wander, scroll to zoom, and it keeps drifting on its own if you let it. Every seed is a different city, and the city is never "loaded": each block is worked out from a hash of its position the moment it comes into view, so you can walk forever in any direction and always come back to the same streets.

Open `index.html` in a browser. Nothing to install, nothing to build. It needs WebGL2.

`?seed=7` picks another city. `?wallpaper` opens straight into wallpaper mode (see Settings). `B` toggles build mode, `R` rotates what you are placing.

This file is the story of how it was made and why it looks the way it does. If you want to change something, read the part about it first: most rules here exist because the obvious version looked wrong.

---

## The scale

One cell is about 15 metres. The street grid sits inside a much larger grid of highways, spaced 224 cells (about 3.4 km) apart. Seven north to south streets and nine east to west streets fill each highway square, a little unevenly, so blocks are not all the same size. Every street is two cells wide; the main avenues carry a second lane each way. Every street leads somewhere: dead ends and pieces cut off from the rest are removed. The one exception is deliberate: suburb cul-de-sacs, short lanes ending in a turning circle. A block with no street round it is left as countryside, and a building that cannot be walked to from a street is not built.

## How it is drawn

Everything on screen is a sprite. Each cell is drawn once with the 2D canvas and copied into a texture atlas on the GPU, and a frame is a single instanced draw call. The frame has two passes. All the ground goes down first, so a pavement or riverwalk can never be painted over a car. Then everything that stands or moves (towers, decks, cars, ships, trains, planes, people) is sorted back to front and drawn. The camera is applied on the graphics card, so the ground and buildings are listed once and reused until the view moves about six cells past them; only the moving things are redone each frame.

## The land

Terrain comes first, and the city fits around it.

- **Sea and rivers.** Main avenues cross rivers in tunnels under the water, with a portal on each bank; other streets stop at the bank. Highways and the railway cross on bridges tall enough for the largest ship, and their piers stay out of the shipping lanes.
- **Coast.** Each stretch of shore is a beach, a marina or a port. Beaches run as sand right into the water, with palms, umbrellas, towels, lifeguard towers and volleyball. Marinas have docks and yachts. Ports have stacked containers, cranes, warehouses and cargo ships moored alongside.
- **Mountains**, forested low down and snow on the peaks. They leave passes for highways and slope down to the sea.
- **Great parks**: a lake with rowing boats, meadows, woods, paths, a castle, carousel, gazebo, fountain, ball field, playground, picnics and kites.
- **Airports**: two runways, taxiways, an apron with jet bridges, terminal, tower, hangars and car park.

## Districts

About four tenths of the land is suburb, a third mid-rise, a fifth downtown and a twentieth industry. Downtown is dense towers, ringed by mid-rise streets and then suburbs. Suburbs and industry each follow only the broad shape of the city, so they form large connected districts. Each suburb block is planned on a standard pattern: a loop road off a street, a T of three cul-de-sacs, or a pair of cul-de-sacs, with straight legs, rounded corners and a slight wander. Every house stands beside a lane or street and has a driveway to it. Here and there is a corner church or a row of shops facing the street. Industry (sheds, tank farms, silos, container yards, chimneys, cooling towers, substations) sits only out of town along the freight line, never against downtown.

## The towers

Plans are modules. A building is a plan (a footprint with heights per cell) plus a small kit of ornaments chosen at random for each cell, so two towers of the same style are rarely the same tower.

Plans: block, art deco, H-shaped, setback with a mast (Empire State), deco crown and needle (Chrysler), bundled tubes (Willis), tapering shaft, slab with wings, cross, terraces, spiral, twin towers with a sky bridge, podium and tower, courtyard block, row houses (terraces with pitched roofs and chimneys), neoclassical hall, gothic cathedral, gothic setback tower, octagonal tower, round tower, pyramid top, church, domed capitol, clock tower, market hall, sawtooth warehouse, ziggurat, wedding cake, glass tower, lancet tower, mansard mansion, beacon tower. Windows come as squares, lancets, ribbons, arches or pairs. Crowns include lanterns, mansards, stepped pyramids, needle clusters and helipads.

Ornaments: crenellated parapets, corner turrets with spires, crow-stepped gables, buttresses, stone bands, awnings, balconies, fire escapes, bay windows, stoops, vertical fins, corner stones, gargoyles, ground-floor arcades, neon signs, belt courses. On the roof: water tanks, air-conditioning units, antennas with a red lamp, pools, roof gardens, pinnacles, pitched roofs.

The mood is meant to be old Gotham: lots of verticals, pinnacles and crowns, copper light in the windows.

## Highways

- They run about 3.4 km apart, never side by side, and no street runs alongside them.
- Each runs in a green corridor with no buildings against it.
- Some stretches of the super-grid are left out on purpose. Where four arms meet there is a **cloverleaf**, where three meet a **trumpet**, and where two meet the road just bends or runs on. Each interchange keeps a wide area of open green.
- Halfway between interchanges there is a plain exit: four slip ramps meet the one cross street, which bridges over the highway. No ramp crosses another road on the way.
- Where a highway or ramp crosses water it rises onto a bridge with stone piers. Arches are fitted to the whole straight crossing, so each one springs from the deck and comes back down to it.
- Ramps are part of the same road network as everything else: a car drives off one road, along the ramp, and merges into the next.

## The metro

A raised line along one avenue in every highway square, and a crossing line in every other square, one passing over the other. Lines never stop: they ride their viaduct over water, highways and parks. Where a mountain is as high as the deck they go into it through a portal at deck height, and under an airfield they ramp down and run underground. Stations have platforms and canopies and are only built where there are buildings around them, and trains stop only there, running straight through elsewhere; trains have tapered cabs, lit windows and doors.

## The railway

A double track crosses the city in a cleared strip, separate from the metro. Freight trains carry boxcars, containers, tank wagons and coal hoppers, and passenger trains run between them. The line never meets a road or water on the level: it climbs onto a bridge over avenues, highways, rivers and sea, cuts through low hills, and tunnels through tall ones and under the airfield. Side streets end short of it.

## Traffic

The road network is a set of lane paths, and every car is simulated on it. It keeps its distance from the car ahead, waits at a red light, turns at junctions and follows bends, enters a junction only when nothing inside crosses its way and there is room beyond, and takes turns where two lanes merge. Only cars near the view exist. If one has been stuck for too long it tries another turn, and as a last resort it is removed.

The fleet follows real roads: mostly white, black, silver and grey, a few blue and red, yellow taxis (more of them downtown), plus SUVs, box trucks, buses and semis.

**Traffic lights** stand where three or four roads meet.

## Boats, planes and people

Boats keep to shipping lanes: closed loops with one lane each way, on the rivers and on open sea. Ferries, yachts, sailboats and barges work the rivers; container ships, tankers, cruise ships, ferries, yachts and sailboats run the sea lanes. Loops never touch and the boats on one share a speed and are evenly spaced, so they cannot collide or get stuck. The bridges are high enough to sail under. Two jets at each airport land, taxi to a free stand, wait, push back and take off again. Airliners cross high over the city on their own lanes of sky. People walk the pavements between crossings and wander plazas, parks and beaches.

## Settings

The button in the top bar opens them. They are remembered in the browser.

- **Detail** and **sharpness** trade looks for speed on a weak GPU.
- **Auto-scroll speed**.
- Switches for traffic, traffic lights, pedestrians, ships, trains, planes and birds.
- **Full screen.**
- **Wallpaper mode** goes full screen, hides every control, and keeps the city drifting. Esc leaves it.

## Build mode

`Build` opens an editor: place a tower in any style and size, paint tiles (road, park, plaza, water, beach, courts, benches), erase, undo, and export or import your changes as a file. Edits are saved per seed in the browser.

## The files

Loaded in this order by `index.html`:

- `js/core.js` shared state, random numbers, palettes, settings
- `js/build.js` building plans, themes and what fills a lot
- `js/layout.js` what is where: terrain, highways, reserves, streets, blocks
- `js/net.js` the road network: lane paths, junctions, interchanges
- `js/metro.js` metro lines and trains
- `js/rail.js` the freight and passenger railway and its level crossings
- `js/zones.js` suburbs and industrial districts
- `js/gl.js` the GPU: atlas and the one draw call
- `js/kit.js` windows, ornaments, courts and other drawing pieces
- `js/sprites.js` how a cell is drawn
- `js/actors.js` vehicle bodies, people, traffic lights, ships, planes, birds
- `js/traffic.js` the car simulation
- `js/editor.js` build mode
- `js/main.js` the frame loop, camera, input, settings panel

## What is not done

- Cars do not change lanes or overtake, and there are no accidents.
- The metro does not branch, and pedestrians do not cross the road.
- Birds and balloons are drawn on a flat overlay.
