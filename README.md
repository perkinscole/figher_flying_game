# Scrapwing (working title)

A dieselpunk game about flying out, scrapping wrecks, robbing other people's airfields and getting home with the loot. Online, up to eight pilots in one sky, made for phones first. Part of the [Lil Bro Games Arcade](https://github.com/perkinscole/coles_menagerie-).

## Run it

Needs Node 20 or newer.

```sh
npm install
npm run dev                  # http://localhost:3000, for working on it
npm test                     # flying, looting, raiding, fighting
npm run build && npm start   # as it runs online. PORT sets the port
```

Any Node host works: build with `npm run build`, start with `npm start`, check `/healthz`. Run a single copy, because the skies are kept in memory.

Progress (parts, planes, what is in the depot) is one small file per player in `DATA_DIR`, `./data` if that isn't set. **Put `DATA_DIR` on a disk that lasts**, such as a Railway volume, or everybody starts over at each deploy.

## How to play

| | Phone | Computer |
| --- | --- | --- |
| Steer: pull down to climb, push up to dive (Menu can flip it) | Left thumb | WASD, arrows or the mouse |
| Fire | FIRE | Space or left click |
| Throttle: stays where you set it. All the way up to take off | The THROTTLE slider | E or Shift for more, Q for less, or the mouse wheel |
| Air brake in flight, wheel brake on the ground | BRAKE | B |
| Landing gear up or down | GEAR | G |

- **Stall:** wings need speed, and a hard pull needs more of it. When the stick shakes and the horn sounds, ease off. In a stall the nose drops and a wing falls: push the nose down, gain speed, then pull out gently.
- **Gear:** wheels down drags, but lets you fly slower. Landing with the wheels up scrapes off a third of the hull.

- **Scrap:** land beside a wreck and stand still while the crew loads.
- **Raid:** land at a pirate camp, or at another player's airfield while they are out, and roll up to the crates. When they're parked at home, the gate is shut. They get an alarm when you start.
- **Get home:** stop at your own airfield to bank the hold. The Meridian, the big airship, also takes it, but keeps a fifth.
- **Get shot down:** you lose the hold and one of your good parts. Both lie where you fell.
- **Workshop:** at home. Try any engine, wings, tail, guns, body and paint on the plane, or design a whole new one, and see it on the runway before you pay, even if you can't afford it yet. BUILD IT pays for everything and fits it in one go. Flak guns are here too.
- **Weather:** sandstorms cross the desert and thunderstorms cross the green side. Inside, you can't see far, the wind shoves you, and no radar finds you. Sand wears down the hull, and lightning strikes.

## Looks and speed

Clouds and storms are worked out dot by dot, small, and laid over the scene. Trees within 300 metres (150 on phones) are made of sprays of leaves, those further off are simple crowns, and grass grows only round a camera that is near the ground. If a device can't keep up, the game eases off by itself: a coarser sky and less grass, no dark corners, fewer pixels, no mirror in the sea, and at last the light version with painted clouds, which it then uses for two days. `?sky=plain` shows the light version, `?low` the phone settings on a computer, and `?debug` adds `game.pose({ t, cam, look, plane, head })` in the console for pictures from a chosen spot.

## In the arcade

`/?room=ABCD` opens the sky with that code, and any four letters work, so the arcade can pick the code (`preset`). With `arcade=1` and `name=`, the player goes straight in. The game has no voice chat of its own, and it leaves the bottom right corner free on computers for the arcade's Mute button. The cabinet picture is `art/planes.webp` (640 by 480).

The arcade's entry for it has the id `planes`:

```js
{
  id: 'planes', name: 'Scrapwing', url: 'https://scrapwing-production.up.railway.app', seats: 8, preset: true,
  blurb: 'Scrap wrecks, rob your friends’ airfields, and fly the loot home.',
  code: /^[A-Z]{4}$/, join: (c) => `/?room=${q(c)}`,
},
```

## Where things are

- `shared/`: what the server and the browser must agree on. `world.js` is the island, `flight.js` how planes fly, `weather.js` the storms, `parts.js` the parts, their numbers and their costs
- `server/room.js`: one sky: hits, loot, raids, pirates. `store.js` keeps progress
- `client/src/main.js`: the game on the screen. `plane.js` puts planes together from the parts in `planes.glb`, `paint.js` paints them, `land.js` is ground and sea, `nature.js` what the ground is made of (earth, leaves, farm fields, the dirt tracks), `plants.js` trees, bushes, grass and rocks, `places.js` sets out airfields, towns, wrecks and the airship from the models in `scenery.glb`, `sky.js` the clouds and storms you can fly through, `post.js` how a frame is put together (sea mirror, dark corners, clouds, glow, grading), `dust.js` sand, rain, dust devils and spray, `puffs.js` smoke and the light version of the clouds, `hud.js` the dials and the map, `shop.js` the workshop, `sound.js` the engine and other noises, `guns.js` gunfire

Each browser flies its own plane, so steering has no delay. The server checks that reports are possible, and decides hits and loot.

## The models

The planes, buildings and the airship are modelled in Blender by a script, so they can be changed and made again:

```sh
pip install bpy             # Blender as a Python package, needs Python 3.13
tools/models/build.sh       # writes planes.glb, mounts.json and scenery.glb to client/src, in about a minute and a half
```

`tools/models/planes.py` has the plane parts, `scenery.py` the airship, airfields, camps, towns and wrecks, and `kit.py` the shapes they are made of. In both, the sections marked `@more` bolt the dieselpunk machinery (smokestacks, pipes, gears, boilers) onto the plain models above them. `trim.pirate` and `trim.blade` go on pirate planes only. Every engine and tail meets every body on the same two rings, so anything fits anything. Each part has a full model for close by and a light one for far away. The camouflage, numbers and wear are painted in the browser, so every plane can have its own.

`client/src/models.js` loads the models and melts them together, so a whole airfield is a handful of draws.

## Guns

Every shot is made by `tools/audio/guns.py` from noise and a falling thump, with no recordings: a light, a heavy and a cannon shot, the thud of guns far off, and bullets landing on them and on you. `client/src/guns.js` picks and mixes them by distance and side.

## Music and radio

`client/src/music.js` plays the band: a theme for the title, a loop on the runway, and a march when you take off. `client/src/chatter.js` decides who says what on the radio, and `radio.js` lets one voice speak at a time: danger breaks in, news waits, small talk is dropped. Each can be turned off in the Menu, and every call is also written on the screen.

- The music was written for this game in `tools/audio/music.py` and is played by the MuseScore General sound library (MIT; the Ubuntu package `musescore-general-soundfont-lossless`).
- The words are in `client/src/audio/calls.json`. To change one, edit it there and run `tools/audio/radio.py`, naming the call. The voices are made by [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) (Apache 2.0); nobody was recorded. A new pirate, wreck or camp needs its calls too, and `npm test` says which are missing.

## Made with

The ground, trees and clouds, every picture, and the engine, the guns and the thunder are made in code. Built with [three.js](https://threejs.org) (MIT) and [Barlow Condensed](https://github.com/jpt/barlow) (OFL).
