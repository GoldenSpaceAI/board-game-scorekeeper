# Board Game Scorekeeper

Two score counters for 2 to 6 players, for phones, tablets and computers.

- **`/` Points:** the screen is split between the players. Tap your side to add a point.
- **`/catan/` Hex Harbor:** a scorekeeper for CATAN games. It counts settlements, cities, victory point cards, Longest Road and Largest Army, and rolls the dice.

Both have custom names and colors, sounds, undo, a winning point with a celebration screen, and full screen mode. Scores are saved on the device, and the app works offline after the first visit.

## Code

Plain HTML, CSS and JavaScript with no build step. Serve the folder from the root of a site, for example with `python3 -m http.server`.

- `shared.js`, `shared.css`: saving, undo, player setup, the win screen, full screen
- `sounds.js`: every sound, made with the browser's synthesizer
- `app.js`, `style.css`: the points page
- `catan/`: the CATAN page; `scene.js` draws the title picture

## Credits

The title picture and icons are original. The title font is Londrina Solid, under the SIL Open Font License (`catan/londrina-LICENSE.txt`).

This is an unofficial fan tool. CATAN is a trademark of its owner, which is not connected with this project.
