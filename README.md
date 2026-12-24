# Sundial chess

[Türkçe](README.tr.md)

Chess in 3D on a giant sundial. As the game goes on, the sun moves and the shadows of the pieces turn with it. The whole game is one HTML file.

![A game after eight moves, with sand clocks behind the board](docs/screenshot.jpg)

## Play

**[arsalan7861.github.io/sundial-chess](https://arsalan7861.github.io/sundial-chess/)**

You can also download [sundial.html](sundial.html) (the download button is at the top right of its page) and open it in a browser. There is nothing to install. Either way it needs an internet connection, because Three.js and the fonts are loaded from the web.

You can play against the computer at three levels, against a friend on the same computer, or against a friend online. The game is in English and Turkish, has four worlds and its own music, and shows a finished game again as a time lapse.

### Online

Choose **A friend online**, then **Invite a friend**, and send your friend the link. They open it and the game begins.

Each of you can write a name. Your friend sees it, and you can change it during the game with the pencil next to it.

In a downloaded file you get a 10-character code instead of a link. Your friend opens the game and pastes the code. Both of you need the same version.

There is no server of its own. The two pages exchange messages through free public MQTT services (HiveMQ, EMQX and shiftr.io), encrypted with a key made from the code, which is also the last part of the link. Anyone who has the code or the link can open the game, so send it only to your friend. These services promise nothing about being available, so the game uses all three at once.

## Rules

The rules are those of standard chess, including castling, en passant, promotion, stalemate and dead positions.

| | |
|---|---|
| Draw by agreement | Either player can offer a draw, once for each move of their own. |
| Draw by claim | After the same position three times, or fifty moves without a capture or a pawn move. |
| Automatic draw | After the same position five times, or seventy-five such moves. |
| Clocks | 3, 5 or 10 minutes each, or no limit. If your time runs out, you lose, unless your opponent has no way left to give mate. |
| Pause | Stops both clocks. Online, both players have to agree to stop and to go on. |
| Undo | Online, your friend has to allow it. |

There is no extra time per move, and touching a piece does not oblige you to move it.

## Change it

You need Node.js. The game itself has no packages to install.

```bash
node build.js
```

This joins the files in `src/` into `sundial.html`.

```bash
npm test
```

This builds the game and runs the tests that need no browser. `npm run test:players` plays online between real browser windows; the top of [test/players.js](test/players.js) says what it needs.

| File | What it does |
|---|---|
| `src/engine.js` | Rules |
| `src/ai.js` | Computer player |
| `src/room.js` | Online connection and encryption |
| `src/main.js` | Scene, controls, clocks and the course of a game |
| `src/music.js` | Music, made while it plays |
| `src/words.js` | All text, in both languages |
| `src/page.html`, `src/style.css` | Page and layout |
| `index.html` | Sends the short address of the site on to `sundial.html` |
