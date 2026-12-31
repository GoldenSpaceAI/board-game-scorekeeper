# Board Game Scorekeeper

Two score counters for 2 to 6 players, for phones, tablets and computers.

- **`/` Points:** the screen is split between the players. Tap your side to add a point.
- **`/catan/` Hex Harbor:** a 3D scorekeeper for CATAN games. The island grows as the players build, and the day passes as the leader nears the winning point. It keeps turns, rolls the dice, and works out Longest Road and Largest Army.

Both have custom names and colors, sounds, undo, a winning point with a celebration screen, and full screen mode. Scores are saved on the device, and the app works offline after the first visit.

## Code

Plain HTML, CSS and JavaScript with no build step. Serve the folder from the root of a site, for example with `python3 -m http.server`.

- `shared.js`, `shared.css`: saving, undo, player setup, the win screen, full screen
- `sounds.js`: every sound, made with the browser's synthesizer
- `app.js`, `style.css`: the points page
- `catan/catan.js`, `catan/catan.css`: the CATAN page's rules, turns, buttons and sounds
- `catan/island.js`: the 3D island and dice
- `catan/scene.js`: a flat picture for devices without 3D
- `catan/three.js`: the parts of three.js that the island uses; `tools/three-parts.js` says how to rebuild it

## Credits

The island, pictures, icons and sounds are original. 3D drawing uses [three.js](https://threejs.org), under the MIT License (`catan/three-LICENSE.txt`). The title font is Londrina Solid, under the SIL Open Font License (`catan/londrina-LICENSE.txt`).

This is an unofficial fan tool. CATAN is a trademark of its owner, which is not connected with this project.
