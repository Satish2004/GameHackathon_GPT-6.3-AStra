# Raipur Rumble

Open **[Play-Raipur.html](Play-Raipur.html)** in Chrome or another browser with WebGL 2 and graphics acceleration enabled. The file includes the game, fonts and artwork. You can copy it to another computer and play offline. [Raipur Rumble.html](Raipur%20Rumble.html) contains the same game with the original PNG textures.

You play Satish against Akhil, the computer opponent. Choose **Start fight** or **Street race**. Press Enter or tap **Skip intro** to go straight to the countdown. Settings lets you disable entrances, set the match length, and change the difficulty, graphics, weather, camera effects and sound.

## Street race

Satish drives the blue coupe and Akhil drives the red one. Each lap of the fictional Raipur circuit runs 3.14 km along a waterfront, past the clock tower, through a lit underpass and back to the start. The selected arena changes the scenery and lighting. Three laps total 9.43 km. Choose five or seven laps in Settings for a longer race.

| Action | Keyboard |
| --- | --- |
| Accelerate | W or ↑ |
| Brake | S or ↓ |
| Steer | A and D or ← and → |
| Nitro | Hold Shift or Space while accelerating above 40 km/h |
| Change chase camera | C |
| Pause | Esc or P |

Both chase cameras stay level and hold a fixed field of view through acceleration, nitro and collisions. Steering responds more gently to short taps at high speed. Turn off **Camera effects** in Settings to hide the nitro speed lines as well.

On a touchscreen, hold **Gas** with one thumb and steer with the other. Stay behind Akhil to refill nitro faster. Braking before the apex helps the tyres grip. The orange turn prompts warn you about approaching bends. The first driver over the finish line wins. The results show the other car's remaining distance if it hasn't crossed the line.

## Fight

Each fighter walks down the runway before the first round. The default is a best-of-five series with 190 HP per fighter and a two-minute limit per round. Win a round by knockout or by leading on health at the bell. Three wins clinch the default series. Tied rounds count toward the round limit. At that limit the fighter with more wins takes the match. A tied score is a draw. Settings also offers best of one or three.

### Fight and free roam controls

| Action | Keyboard |
| --- | --- |
| Move or circle Akhil | WASD or arrow keys |
| Jab, then cross | Tap J twice in rhythm |
| Kick | K |
| Guard | Hold L |
| Dodge | Space, with an optional movement direction |
| Fury strike | F when the orange bar fills |
| Pause | Esc or P |
| Run in free roam | Hold Shift |
| Turn the free-roam camera | Drag on the game view |

Striking and guarding build Fury. A full charge lets you lunge through Akhil's guard. A heavy hit can knock a fighter into a crate or drum. You can also strike the props directly.

On touchscreens, drag the left stick and tap the action buttons on the right. Hold Guard to block. Push the stick to its edge to run in free roam. Landscape gives the widest view.

## Exploring Raipur

**Free roam** connects three short street sections. From Marine Drive, move right along the road to reach Ghadi Chowk, then continue right to Naya Raipur. Choose **Fight Akhil** in any district to enter its ring. The game compresses the geography and uses original interpretations of the landmarks.

- The lake, flag and promenade take inspiration from [Telibandha Lake and Marine Drive](https://www.tripoto.com/punjab/trips/marine-drive-raipur-telibandha-lake-5b2b5ac886cd8).
- The junction frames the [Nagar Clock](https://raipur.gov.in/en/places-to-visit/) in a night scene.
- The Naya Raipur section uses a skyline inspired by the [Mahanadi Bhawan complex](https://navaraipuratalnagar.com/NRDARevampTheme/archive/Document_0.pdf#page=44).

## Rendering and scope

This is a Three.js browser prototype with a compact playable street, three fight locations and one closed racing circuit. The original car meshes have animated wheels, steering, brake lights and boost jets. The racing model uses speed, grip, banking, steering inertia, braking and lane position along a fixed route. It is an arcade driving model. The venue is an artistic interpretation of Raipur.

Hand-built meshes, procedurally posed joints, ankle and wrist inverse kinematics, and a spring-driven shirt hem animate the two fictional fighters. The character textures, distant panoramas, shop textures, title art and wordmark were created using built-in ImageGen. [ART.md](ART.md) lists the files and prompts.

The game builds 2048 × 2048 road maps for color, normals, and packed ambient occlusion, roughness and metalness. Higher graphics settings add planar reflections, shadow maps, depth-based ambient occlusion, fog scattering around streetlights, depth of field, and radial blur at impact. Image-based lighting uses a synthetic HDR environment derived from each panorama. The game uses hemisphere lighting for bounce light and a warm rim shader on skin. These are approximations. The game has no real-time global illumination solver, measured HDRI capture, subsurface simulation, full garment physics or motion capture.

Landmarks in the distance are panoramic scenery. Nearby shops, rails, lamps, road markings, auto-rickshaws and destructible props use 3D geometry. Street props are stationary. Destruction is limited to crates and drums. Web Audio provides engine revs, tyre noise, entrance cues, strikes, impacts, rain and menu sounds. The build includes no music.

## Development

With Node.js 22 and npm installed, use these commands in the project directory.

| Command | Result |
| --- | --- |
| `npm ci` | Install the pinned dependencies |
| `npm start` | Serve the built game from `dist/` on all IPv4 interfaces on port 8001 |
| `npm run dev` | Start Vite for local development |
| `npm test` | Run combat, rig, series and race tests |
| `npm run build` | Produce the web directory in `dist/` and rebuild the offline HTML |
| `npm run compact` | Build both offline editions with Python 3 and Pillow with WebP support |
| `npm run preview` | Preview the built web directory |

Serve the **contents** of `dist/` at the root of a site. For local play, use the standalone HTML in the project root. The standalone file includes the Three.js and Inter Tight licenses.

## Host on port 8001

In an SSH session as `satish` on the Ubuntu server, run `/home/satish/Game/start-game.sh`. The launcher checks for a running copy of the game. If needed, it enables the per-user `raipur-rumble.service` unit and checks that the page and icon received over HTTP match this build. If the service manager is unavailable, it attempts a background Node process without automatic restarts. The launcher records results in `game-start.log` and background server output in `game-server.log`. The unit uses the system copy of Node.js and serves the files from `dist/`. Restart it after rebuilding to load the new files.

- Inspect the service with `systemctl --user status raipur-rumble.service`.
- Restart the game with `systemctl --user restart raipur-rumble.service`.
- Stop and disable it with `systemctl --user disable --now raipur-rumble.service`.

The local check cannot confirm the external route to `http://98.70.45.143:8001/`. The public IP must route to this host and inbound TCP 8001 must be allowed for the intended players. The launcher leaves network and firewall rules unchanged.
