# Ultimatum

A first-person war between two cities, in the browser.

Fight as a soldier, drive tanks, call artillery and aim the missile. The war runs as a simulation ten ticks a second while you move and fight at full frame rate. Play solo against the AI, or online where everyone builds the same war from the host's seed.

## Run it locally

No build step. Serve the folder with any static web server and open it:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

## What's in here

| Path | What it is |
|---|---|
| `index.html` | Page, menus and styles |
| `game/main.js` | Startup and the game clock |
| `game/sim.js`, `war.js`, `scenario.js`, `europe.js` | The war simulation and scenarios |
| `game/ai.js` | AI commanders and units |
| `game/fps.js`, `arms.js` | First-person movement and weapons |
| `game/scene.js`, `models.js`, `fx.js`, `assets.js` | 3D world, models and effects |
| `game/hud.js`, `audio.js`, `net.js` | HUD, sound, online play |
| `game/three.js` | [three.js](https://threejs.org) (MIT) |
| `music/` | Soundtrack |


## Music

The files in `music/` were generated with AI music tools and are **not** covered by the MIT license. Please don't reuse them outside this game.

## Contributing

Contributions are welcome: bug fixes, features, art, sound and ideas. See [CONTRIBUTING.md](CONTRIBUTING.md) to get started, or open an issue to say hi.

## License

Code is released under the [MIT License](LICENSE).
