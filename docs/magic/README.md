# The new magic of Firefly Valley (work in progress)

This branch holds the new look, animation and sound of all the magic. It is **not in the live game** (`main`) yet. It is here so that it can be read and reviewed.

Firefly Valley is a three.js (r170) browser game, in Bulgarian, played on an iPhone held horizontally. The style is cozy and stylised, closest to Palia. The hero is a cat who is seen from behind her right shoulder.

## What the owner wants
- All the magic should look gorgeous and be gorgeously animated.
- It must fit the style of the game: soft light and textured surfaces, **no black outlines**, no flat hard colour steps.
- Every skill is its own idea. A mix of two elements looks like one new material.
- Every skill can be aimed. Magic is only for fighting. There are no cooldowns.
- Fire and ice are liked as they are and should not change.
- It must run smoothly on an iPhone.

## The open question: which of three styles?
The same magic can be drawn in three ways. Set `window.MSTYLE` before the game loads (1 is used when nothing is set).

| `MSTYLE` | Style | Picture |
|---|---|---|
| 1 | like real nature | [nature.jpg](pictures/nature.jpg) |
| 2 | made of light | [light.jpg](pictures/light.jpg) |
| 3 | soft painting | [soft-painting.jpg](pictures/soft-painting.jpg) |

0 is the old version with black outlines. The owner did not like it.

In the code, `STY` is the chosen style, and `SV(a, b, c, d)` picks the value for style 0, 1, 2 or 3. Once a style is chosen, the other ones will be taken out.

## The files
| File | What it does |
|---|---|
| [`magic.js`](../../magic.js) | The engine: painted sheets, ribbons, water, stone, ice, vines, leaves, lightning, glow, marks on the ground |
| [`elements.js`](../../elements.js) | The 13 elements: fire, water, earth, air, life, lightning, ice, light, shadow, space, time, summoning, beast |
| [`arts.js`](../../arts.js) | The 78 skills, six for each element, and the 13 basic blows |
| [`spells.js`](../../spells.js) | The shapes for mixes of two elements: bolt, beam, wave, serpent, meteor, dome and others |
| [`alloys.js`](../../alloys.js) | The 78 materials that come from mixing two elements |
| [`dragon.js`](../../dragon.js) | The body of the dragon |
| [`aim.js`](../../aim.js) | Aiming with the thumb |
| [`sound.js`](../../sound.js) | Plays the sounds from the place where a spell lands |
| [`assets/magic/`](../../assets/magic) | The picture sheets and the sounds (free CC0 recordings, see `snd/SOURCES.txt`) |

`game.js`, `arcane.js`, `fcam.js` and `index.html` are changed too, so that the game uses the new magic. To see only those changes, compare this branch with `main`. `test-page-buttons.js` is the small bar with buttons from the private test page. The game does not load it.

## Not done yet
- The owner has not chosen a style.
- The speed has not been measured on an iPhone.
- The file hashes in `index.html` and the version in `sw.js` are not updated. They must be before this can go live.
- The old skill code that `arts.js` replaces is still in `game.js`.
