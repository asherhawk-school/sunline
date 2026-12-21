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

A room code lets anyone who knows it on the same host join. Use a nickname. A driver's name, movement, score, route and recent practice events are visible to other clients in that room. The game server keeps rooms in memory. The browser saves preferences and best lesson scores locally when storage is available. There are no accounts or trackers in the game.

## Controls

| Action | Solo or driver 1 | Driver 2 |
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

**G** opens lessons, **H** opens the guide and its 18-question quiz, **V** toggles sound and **Esc** opens the menu. **Backspace** retries the current approach for the primary driver. In solo and network play, the arrow keys also work. Touch controls are available for solo and network play under **Settings**. Local split screen requires a keyboard.

## Practice on the road

- **Turning.** With steering assist enabled, signal at least 100 ft before a turn. Tap the same signal again to cancel. The assist follows the indicated street as you enter. Use the pedals to control your speed. With steering assist off, you also need to steer the turn.
- **Stopping.** Hold the brake until the car is stationary behind the white line. In lessons, hold the look controls in order to check left, right and left again at stop signs. Wait for people crossing and traffic that has priority. If a safety intervention stops you, lift off the accelerator and then reapply it when safe.
- **Lights.** Some intersections prohibit turning on red. At other circular reds you may wait for green or practice a signaled right after a complete stop, the three view checks and yielding. A green light never overrides a blocked exit or someone crossing.
- **School run.** Look for posted 15 mph streets. On the undivided road beside Palm School, both directions stop for the bus's flashing red lights. Wait for the flashers to stop and the crossing to clear.
- **Parking.** On the final street of each lesson, signal right and slow below 10 mph. Parking assist lines you up with the green curbside box. Brake to zero inside it and set the parking brake. To leave after a lesson, release the brake, check for traffic and signal left.
- **Rain.** Stop outside a junction and enable rain in Settings. Buckle up, switch on the low beams and wipers, and start slowing sooner. The game uses a practice target 5 mph below the posted limit and a four-second following gap in rain.
- **Feedback.** Review the drive log in the menu. Lessons repeat a missed approach. The Downtown test disables speed assist and restarts after a mistake. A score of zero restarts a drive. The assisted steering and safety stops keep the exercise within the street network.

Sunline practices selected situations on two-way city streets. The 13 mph turn target, brief stop detection interval, scan inputs, rain targets, point values and retries are game mechanics. The game does not model every California law, road design or hazard. It does not assess real-world fitness to drive or replace the California Driver's Handbook, professional instruction or supervised practice.

### California DMV references

The in-game guide links each topic to the corresponding handbook section. For traffic controls and priority, read [Laws and Rules of the Road](https://www.dmv.ca.gov/portal/handbook/california-driver-handbook/laws-and-rules-of-the-road/). The [continuation on sharing the road](https://www.dmv.ca.gov/portal/handbook/california-driver-handbook/laws-and-rules-of-the-road-cont1/) covers schools, school buses and safe speeds.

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
| `npm test` | Run simulation, map, collision clearance and live local WebSocket tests |
| `npm run build` | Make a single offline game in `dist/index.html` and refresh license notices |
| `npm run serve` | Run an existing build on `HOST` and `PORT`, defaulting to 127.0.0.1 and 3000 |
| `npm start` | Build, then serve the game and multiplayer rooms |
| `npm run pages` | Rebuild and update `docs/index.html` |
| `npm run package` | Update the static game and generate the standalone HTML and Mac launcher in `release/` |

### Put it on GitHub

Commit **the contents of this directory** at the repository root so that `package.json`, `src/` and `docs/` are at the top level. Generated dependencies, temporary builds and local environment files are excluded by `.gitignore`. The included `docs/index.html` is ready to publish. After editing the source, run `npm run pages` and commit the updated page too.

For solo and split screen, choose **Settings → Pages → Deploy from a branch**, select the branch containing the game and choose **/docs**. See [GitHub's publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

[GitHub Pages serves static files](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). To play in network rooms over the internet, deploy this repository to a Node.js host that supports persistent WebSockets. Use one server process for all players. Set `HOST=0.0.0.0`, use the provider's `PORT`, install with `npm ci`, build with `npm run build` and start with `npm run serve`. Use HTTPS and forward WebSocket upgrades for `/drive` on the same hostname. The health check is `/health`. Players should open that hosted game URL for network play. This project is designed for small, trusted groups.

## How the game fits together

- `shared/world.js` defines the road graph, speed signs, grades, signal phases and route planning.
- `shared/simulation.js` runs a fixed 60 Hz simulation for solo, local split screen and the room server. Automated tests finish every lesson in sun and rain using the normal vehicle controls.
- `src/scene/` builds the original 3D vehicles, street markings, buildings, coastline, people, weather and driver view in Three.js. `src/audio.js` synthesizes sound locally.
- `src/main.js`, `src/hud.js`, `src/menu.js` and `src/map.js` handle player input and the interface. `src/lessons.js` contains the handbook links and knowledge quiz.
- `server.js` owns the room state. Clients send controls, and `src/network.js` interpolates snapshots sent 20 times per second. Opening a menu removes your car from active network traffic temporarily.
- [Third-party notices](THIRD_PARTY_NOTICES.md) cover Three.js, ws and the bundled fonts.
