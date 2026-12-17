# Big Bad Wool
*One of these sheep is not like the others.*

![Three.js](https://img.shields.io/badge/Three.js-0.170-black) ![WebRTC](https://img.shields.io/badge/WebRTC-PeerJS-orange) ![Web Audio](https://img.shields.io/badge/Web_Audio-API-blue) ![Zero backend](https://img.shields.io/badge/Zero-Backend-green)

A browser social-deduction game for 1 to 6 players (solo with AI bots). This is a fan project inspired by the party game of the same name.

## Roles
- **Wolf:** disguised as a sheep; eats before hunger runs out.
- **Shepherd:** lantern, whistle, limited shots and the Eagle Eye view.
- **Sheep:** extra players who blend in and help.

Wolves win by eating the herd to the critical loss line or removing all shepherds. Shepherds win by removing all wolves or surviving the timer.

## Controls
| Action | Key |
|---|---|
| Move | WASD / arrows; shepherds turn with the mouse |
| Bite or shoot | Left click (wolf: Space too) |
| Whistle | Q / right click |
| Graze, inspect, bark | E |
| Eagle Eye | F / middle click |
| How to play | H |

## Architecture
```
index.html      UI, HUD, lobby
style.css
js/world.js     scene, models, cameras
js/flock.js     AI sheep
js/gameplay.js  host rules, bots, effects, controls
js/network.js   PeerJS star topology (host is authoritative)
js/audio.js     synthesized sound
```
The host's browser runs the simulation at 20Hz. PeerJS's public service handles signalling; game data goes peer to peer (or through a relay on strict networks). Roles are hidden in the normal UI, but the host can inspect them with developer tools.

## Run locally
`python3 -m http.server 8000`, then open http://localhost:8000. An internet connection is required.

## Contributing
Fork, branch, test with two browser windows, then open a pull request describing the change. Keep the project free of build steps.

## Deploy at geometrics.me/projects/big-bad-wool
Keep the trailing slash in the address: relative paths depend on it.

**Static HTML or GitHub Pages**
```
projects/index.html          <- your arcade hub
projects/big-bad-wool/       <- index.html, style.css, js/
```
Hub card: `<a href="./big-bad-wool/">Big Bad Wool</a>`

**Next.js:** copy the game to `public/projects/big-bad-wool/`, make the hub at `app/projects/page.jsx`, link with a plain `<a href="/projects/big-bad-wool/">`, and set in `next.config.mjs`:
```js
export default {
  trailingSlash: true,
  async rewrites() {
    return [{ source: '/projects/big-bad-wool/', destination: '/projects/big-bad-wool/index.html' }];
  }
};
```
`trailingSlash` applies to the whole site. A static export (`output: 'export'`) ignores rewrites and needs none.

**Vite / React:** copy the game to `public/projects/big-bad-wool/`. If your host sends that URL to the React app, put this before the catch-all in `vercel.json`:
```json
{ "trailingSlash": true,
  "rewrites": [{ "source": "/projects/big-bad-wool/", "destination": "/projects/big-bad-wool/index.html" }] }
```
On Netlify, existing files are served before redirect rules, so no extra rule should be needed.

**Game hosted separately (Vercel):** in the portfolio's `vercel.json`, with `"trailingSlash": true`:
```json
{ "source": "/projects/big-bad-wool/:path*", "destination": "https://YOUR-GAME.vercel.app/:path*" }
```

## License
MIT License. Copyright (c) 2026 [your name]

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
