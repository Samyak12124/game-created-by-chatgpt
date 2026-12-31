# Rift Arena

An offline anime fighting game with an explorable, scrolling 2.5D realm and nine fighters rendered from the supplied 3D models.

## Play

Open **Rift Arena.html** in a modern browser. Explore starts in Maple Village. Follow the trails to the Silver River, cross at a wooden bridge, visit Snowpeak Mountains, and discover three arenas. Walk onto an arena and interact to start a fight against the selected opponent. The map shows landmarks, your position, and cleared arenas.

### Exploration

| Action | Key |
| --- | --- |
| Move around the realm | WASD or arrow keys |
| Interact | E |
| Open or close map | M |
| Close map or noticeboard | Escape |

### Fighting

| Action | Key |
| --- | --- |
| Move | A / D or left / right arrow |
| Jump | W or up arrow |
| Strike | J |
| Kick | K |
| Special | L, costs 35 energy |
| Guard | Hold Shift |
| Pause | Escape |

Touch devices show on-screen controls. Sound effects can be enabled in the top bar. Versus and Training remain available from the navigation. Versus is first to two rounds. Training uses a stationary dummy.

Your world position, selected fighters, and cleared arenas are saved in the browser's local storage when available.

## Editable source

- `index.html`, `style.css`, `game.js`, and `world.js` contain the interface, combat, and world logic.
- `public/fighters` contains the rendered frames.
- `source_assets` contains the extracted models and textures.
- Run `python build_offline.py` after editing to rebuild the portable file.
- Optionally run `python server.py` and open `http://127.0.0.1:8765` to serve the editable version.
- `extract_assets.py` extracts the supplied archives from Downloads. `render_fighters.py` renders the frames with Blender in background mode.
- Run `node test_game.cjs` and `node test_game.cjs --bundle` from this folder to check the source and portable game logic.

The characters use rendered 2D poses. The game does not run the original 3D rigs in real time.
