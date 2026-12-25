# Sundial chess

[Türkçe](README.tr.md)

Chess in 3D on a giant sundial. As the game goes on, the sun moves and the shadows of the pieces turn with it. It is made with React and Three.js.

![A game after eight moves, with sand clocks behind the board](docs/screenshot.jpg)

## Play

**[arsalan7861.github.io/sundial-chess](https://arsalan7861.github.io/sundial-chess/)**

It runs in the browser, on computers and phones. There is nothing to install.

You can play against the computer at three levels, against a friend on the same computer, or against a friend online. The game is in English and Turkish, has four worlds and its own music, and shows a finished game again as a time lapse.

### Online

Choose **A friend online**, then **Invite a friend**, and send your friend the link. They open it and the game begins.

Each of you can write a name. Your friend sees it, and you can change it during the game with the pencil next to it.

Your friend can also type the 10-character code at the end of the link on their own start screen. If your two pages come from versions that don't understand each other, the game says so and asks you both to reload.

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

You need Node.js 20.19 or newer.

```bash
npm install
```

```bash
npm run dev
```

This opens the game at a local address and shows each change as you save it. `npm run build` puts the finished site into `dist/`. Every push to `main` is tested, built and published by [GitHub Actions](.github/workflows/publish.yml).

| Command | What it tests |
|---|---|
| `npm test` | Rules, computer player, encryption, connection, words and music, without a browser |
| `npm run test:scene` | The picture: that it goes on while a player thinks and rests when nobody is there, uses no more memory after many games, and comes back if the graphics card drops it |
| `npm run test:players` | Online games between real browser windows |

The last two need a browser: `npx playwright install chromium`. None of the tests make a sound.

| Folder | What is in it |
|---|---|
| `src/logic/` | Rules, computer player, online connection and encryption, music, and all text in both languages |
| `src/game/` | The course of a game: moves, clocks, endings, online play, sound, the four worlds |
| `src/ui/` | The interface, in React |
| `src/scene/` | The 3D scene, in React Three Fiber |

The world stays alive while you think about your move. After three minutes without a move or a touch, the scene draws half as many pictures, and fifteen minutes later it rests until something happens again. In a hidden tab it draws nothing.
