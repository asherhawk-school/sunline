# Sunline

Explore Solara Bay in a 3D driving game built around California road rules. Follow the coast, visit the school, cross the bridges to Marina Keys or head up to the observatory. The city has 7 districts, 87 two-way street segments and 54 junctions across roughly 9.7 miles of road.

![A yellow Sunline coupe on Ocean Drive with Sunset Pier to the left](docs/preview.png)

## Play now

**Open [docs/index.html](docs/index.html) in a recent browser with WebGL 2.** If you are viewing this on GitHub, download and extract the repository first. That file is the complete offline game with all art, code and fonts included. The root `index.html` is the development entry point.

Press **G** and choose **Coastal basics** for a guided first drive. Press **B** to buckle up, check around you, then accelerate with **W**. Use **S** to slow down. For a free drive, choose a destination with **M** or simply follow the roads. Your score starts at 100. Explore at a safe speed and try to finish without a correction.

## Drive with friends

### Two players on one keyboard

Open **Multiplayer → Start two-player**. Each driver gets a separate car, score, camera and map. Starting a lesson puts both cars on that route. Select a destination on your map and choose **Meet here** to share it. The other driver opens their map and chooses **Join route**. Accepting new directions ends that driver's current lesson.

### Two to eight players on separate devices

Everyone opens the game on the **same running Sunline server**. The downloaded HTML file alone supports single-player and split screen.

1. Choose a host computer with Node.js 22.12 or newer and npm. On macOS the packaged **Host Multiplayer.command** includes the server and game. Launching it shares the game on your local network and opens the browser. If you are using the source, follow the setup below.
2. On a trusted Wi-Fi network, have everyone open the same LAN address printed by the server. A link starting with `localhost` or `127.0.0.1` works only on the host computer.
3. Pick rain or sunshine before creating the room. Open **Multiplayer**, enter a display name and select **Create room**. Share the invite link or six-character code with your friends. They enter their own names and choose **Join room**.
4. Choose **Drive together** to leave the room menu. Share a meeting point from the map or drive independently. Drivers see the same traffic, pedestrians, signals, bus and weather. Each driver controls their own lessons.
5. Keep the host process running. Press **Control+C** in its terminal to end the server. Rooms disappear once their last driver leaves. Leaving in the browser does not shut down the server.

A room code lets anyone who knows it on the same host join. Use a nickname. A driver's name, plate, movement, score, route and recent practice events are visible to other clients in that room. The game server keeps rooms in memory. The browser saves preferences and best lesson scores locally when storage is available. There are no accounts or trackers in the game.

## Controls

| Action | Solo or driver 1 (default keys) | Driver 2 |
| --- | --- | --- |
| Buckle up | B | Enter |
| Accelerate / brake | W / S or Space | ↑ / ↓ |
| Steer | A / D | ← / → |
| Signal left / right | Q / E | Comma / period |
| Look left / right | Hold Z / X | Hold N / M |
| Look behind | Hold F | Hold J |
| Change camera | C | K |
| Select reverse or drive while stopped | R | Slash |
| Set or release parking brake | P | L |
| Low beams and wipers in rain | T | U |
| Accept retry or finish | Enter or B | Enter |
| Map | M solo, 1 in split screen | 2 |
| Photo mode (Enter saves a picture) | O | O |

**G** opens lessons, **H** opens the guide and its 19-question quiz (shuffled on every attempt), **V** toggles sound and **Esc** opens the menu. **Backspace** retries the current approach for the primary driver. In solo and network play, the arrow keys also work. To change driver 1's keys, open **Settings → Keyboard**, choose a control and press the new key. Choosing a key that is already in use swaps the two controls. Menu keys, Space, the arrow keys and driver 2's keys stay fixed, and **Reset keys** restores the defaults. Touch controls are available for solo and network play under **Settings**. Local split screen uses one keyboard, two controllers or one of each.

### Controller

Plug in or pair any controller that your browser recognizes with the standard layout, such as Xbox, PlayStation or Switch Pro, and press a button. The on-screen hints switch to controller buttons. The triggers are pressure sensitive, so a light squeeze gives gentle throttle or braking. In split screen the first controller drives car 1 and the second drives car 2.

| Action | Controller |
| --- | --- |
| Accelerate / brake | RT / LT (analog) |
| Steer | Left stick or D-pad ← → |
| Signal left / right | LB / RB |
| Buckle up, retry or continue | A |
| Set or release parking brake | X |
| Change camera | Y |
| Select reverse or drive while stopped | D-pad ↓ |
| Low beams and wipers in rain | D-pad ↑ |
| Look left / right / behind | Right stick ← / → / ↓ |
| Map / menu | View / Menu |
| Photo mode (A saves a picture) | Press the left stick (L3) |

In menus, move with the D-pad or left stick, choose with **A**, switch tabs with **LB** / **RB** and close with **B**. Controllers with rumble give a short buzz for each correction. If a controller disconnects mid-drive, the game pauses.

## Lessons and progress

| Lesson | Where | Practice |
| --- | --- | --- |
| 1 · Coastal basics | Sunset Beach | Stops and right turns |
| 2 · School run | Palm Village | Crosswalks and the 15 mph school limit |
| 3 · Island crossing | Marina Keys | Bridge speed changes and yielding |
| 4 · Harbor loop | Harbor Point | Yields, a right on red and a signaled left at a light |
| 5 · Canyon climb | Canyon Hills | Hills and a run of ridge stop signs |
| 6 · Siren response | Vista Heights | Making way for an ambulance from behind and from ahead |
| 7 · Downtown test | Downtown | Final assessment without speed assist |

The **Lessons** tab also shows your lifetime miles, junctions, lessons finished and districts seen, plus thirteen badges to earn. Badges cover a first lesson, a three-star drive, a lesson in the rain, a run of 20 clean junctions, all seven districts, 10 miles in total, a mile with friends, an errand run, making way for three ambulances, a three-day streak of daily drives, a perfect quiz, passing the test and three stars everywhere. Progress stays in this browser. Best scores saved before the new lessons were added are kept.

### Daily drive

The card at the top of the **Lessons** tab starts the drive of the day: three landmarks with set weather and light, chosen from the date. Everyone with the same version of the game gets the same drive, and a new one starts at midnight on your device. Corrections count first and time only breaks ties, so a clean run always beats a fast one. Drive it as often as you like, build a streak by finishing one each day, and use **Copy result** to share a short text summary. It is a solo drive, and your own weather and light settings return with your next drive.

### Emergency vehicles

Now and then an ambulance with its siren on comes through town. Traffic pulls over for it, and so should you: clear any intersection first, signal right, ease to the right edge and stop until it has passed. On a free drive, stopping in the lane earns advice and driving on costs points. The **Siren response** lesson practices both directions. Turn the visits off for solo and split-screen free drives with **Emergency vehicles** in Settings. They always appear in that lesson and in network rooms.

### License plate and driver card

Choose up to seven letters, digits and spaces for your plate under **Settings → Car color and plate**. Other drivers in a room see it too. **View driver card** at the bottom of the Lessons tab draws a souvenir with your car, plate, stats and standing, and **Save picture** downloads it as a PNG. It is a game souvenir, not a license or a form of ID.

### Errand runs

Choose **Errand run** on the Map or Lessons tab for a timed free drive to three random landmarks across town. Directions to each stop appear automatically, a chip under your score shows the current stop and the clock, and the game keeps your best time. Corrections still apply. Errand runs work solo, in split screen and in network rooms.

### Ghost replay

Your best run of each lesson is saved in this browser and comes back as a see-through car labeled **Best run** the next time you take that lesson. A run replaces the ghost when it scores higher, or scores the same in less time, and the report card says when a new ghost was saved. Turn it off with **Ghost car** in Settings.

### Time of day, spoken directions and photo mode

- **Time of day** in Settings picks **Day**, **Golden hour** or **Night**. Golden hour lowers the sun for a warm evening sky and long shadows. At night the sky fills with stars and a moon, about 470 street lamps light the road, and every car throws a headlight beam. It changes the look only, so you can use it in any room.
- **Spoken directions** in Settings reads turns, signals and corrections aloud using your browser's built-in voice. Nothing leaves your device.
- **Photo mode** hides the interface. Press **O** (or **L3** on a controller) to toggle it, and **Enter** (or **A**) to save a PNG of the current view. It closes on its own when a correction needs your attention.

## Practice on the road

- **Turning.** With steering assist enabled, signal at least 100 ft before a turn. Tap the same signal again to cancel. The assist follows the indicated street as you enter. Use the pedals to control your speed. With steering assist off, you also need to steer the turn.
- **Stopping.** Hold the brake until the car is stationary behind the white line. In lessons, hold the look controls in order to check left, right and left again at stop signs. Wait for people crossing and traffic that has priority. If a safety intervention stops you, lift off the accelerator and then reapply it when safe.
- **Lights.** Some intersections prohibit turning on red. At other circular reds you may wait for green or practice a signaled right after a complete stop, the three view checks and yielding. A green light never overrides a blocked exit or someone crossing.
- **School run.** Look for posted 15 mph streets. On the undivided road beside Palm School, both directions stop for the bus's flashing red lights. Wait for the flashers to stop and the crossing to clear.
- **Sirens.** Drive to the right edge and stop for an emergency vehicle using its siren and lights, whichever way it is coming from. If you are in an intersection, continue through it first.
- **Parking.** On the final street of each lesson, signal right and slow below 10 mph. Parking assist lines you up with the green curbside box. Brake to zero inside it and set the parking brake. To leave after a lesson, release the brake, check for traffic and signal left.
- **Rain.** Stop outside a junction and enable rain in Settings. Buckle up, switch on the low beams and wipers, and start slowing sooner. The game uses a practice target 5 mph below the posted limit and a four-second following gap in rain.
- **Feedback.** Each finished lesson ends with a report card showing up to three stars, your score against your personal best, the drive time and any corrections, with buttons to retry, review the rules or go on to the next lesson. Three stars means no corrections. Review the drive log in the menu. Lessons repeat a missed approach. The Downtown test disables speed assist and restarts after a mistake. A score of zero restarts a drive. The assisted steering and safety stops keep the exercise within the street network.

Sunline practices selected situations on two-way city streets. The 13 mph turn target, brief stop detection interval, scan inputs, rain targets, point values and retries are game mechanics. The game does not model every California law, road design or hazard. It does not assess real-world fitness to drive or replace the California Driver's Handbook, professional instruction or supervised practice.

### California DMV references

The in-game guide links each topic to the corresponding handbook section. For traffic controls and priority, read [Laws and Rules of the Road](https://www.dmv.ca.gov/portal/handbook/california-driver-handbook/laws-and-rules-of-the-road/). The [continuation on sharing the road](https://www.dmv.ca.gov/portal/handbook/california-driver-handbook/laws-and-rules-of-the-road-cont1/) covers schools, school buses, emergency vehicles and safe speeds.

Check [Introduction to Driving](https://www.dmv.ca.gov/portal/handbook/california-driver-handbook/introduction-to-driving/) for signals and lights, [Navigating the Roads](https://www.dmv.ca.gov/portal/handbook/california-driver-handbook/navigating-the-roads/) for turns, and [the parking section](https://www.dmv.ca.gov/portal/handbook/california-driver-handbook/navigating-the-roads-cont1/) for curbs. [Safe Driving](https://www.dmv.ca.gov/portal/handbook/california-driver-handbook/safe-driving/) covers following distance and weather. Its [occupant safety section](https://www.dmv.ca.gov/portal/handbook/california-driver-handbook/safe-driving-cont1/) covers restraints.

## Build from source

From the folder containing `package.json`, install the pinned dependencies and start the server.

```sh
npm ci
npm start
```

Open [the local game](http://127.0.0.1:3000/). To serve other devices on a trusted network, stop that process and start it again with a LAN bind address. For macOS or Linux, use the following command.

```sh
HOST=0.0.0.0 npm start
```

For PowerShell, set the variable in the current shell before launching.

```powershell
$env:HOST = "0.0.0.0"
npm start
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite with live reload and room support |
| `npm test` | Run simulation, lesson, errand, controller, voice, progress, map, collision clearance and live local WebSocket tests |
| `npm run build` | Make a single offline game in `dist/index.html` and refresh license notices |
| `npm run serve` | Run an existing build on `HOST` and `PORT`, defaulting to 127.0.0.1 and 3000 |
| `npm start` | Build, then serve the game and multiplayer rooms |
| `npm run pages` | Rebuild and update `docs/index.html` |
| `npm run package` | Update the static game and generate the standalone HTML and Mac launcher in `release/` |

GitHub Actions runs `npm test` and `npm run build` on every pull request and push to `main`.

### Put it on GitHub

Commit **the contents of this directory** at the repository root so that `package.json`, `src/` and `docs/` are at the top level. Generated dependencies, temporary builds and local environment files are excluded by `.gitignore`. The included `docs/index.html` is ready to publish. After editing the source, run `npm run pages` and commit the updated page too.

For solo and split screen, choose **Settings → Pages → Deploy from a branch**, select the branch containing the game and choose **/docs**. See [GitHub's publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

[GitHub Pages serves static files](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). To play in network rooms over the internet, deploy this repository to a Node.js host that supports persistent WebSockets. Use one server process for all players. Set `HOST=0.0.0.0`, use the provider's `PORT`, install with `npm ci`, build with `npm run build` and start with `npm run serve`. Use HTTPS and forward WebSocket upgrades for `/drive` on the same hostname. The health check is `/health`. Players should open that hosted game URL for network play. This project is designed for small, trusted groups.

## How the game fits together

- `shared/world.js` defines the road graph, speed signs, grades, signal phases and route planning.
- `shared/simulation.js` runs a fixed 60 Hz simulation for solo, local split screen and the room server, and `shared/siren.js` drives the ambulance and decides who has to make way. Automated tests finish every lesson in sun and rain using the normal vehicle controls.
- `src/scene/` builds the original 3D vehicles, street markings, buildings, coastline, people, weather, night lighting and driver view in Three.js. `src/audio.js` synthesizes sound locally.
- `src/main.js`, `src/hud.js`, `src/menu.js` and `src/map.js` handle player input and the interface. `src/gamepad.js` reads controllers and moves focus around menus. `src/progress.js` keeps lifetime stats and badges, `src/errands.js` runs errand routes, `src/daily.js` picks the daily drive and keeps its streak, `src/card.js` draws the driver card, `src/voice.js` reads directions aloud, `src/ghost.js` records and replays best runs and `src/keys.js` handles remappable keys. `src/lessons.js` contains the handbook links and knowledge quiz.
- `server.js` owns the room state. Clients send controls, and `src/network.js` interpolates snapshots sent 20 times per second. Opening a menu removes your car from active network traffic temporarily.
- [Third-party notices](THIRD_PARTY_NOTICES.md) cover Three.js, ws and the bundled fonts.
