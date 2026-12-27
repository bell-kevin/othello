<a name="readme-top"></a>

# Othello

Play it here: <https://bell-kevin.github.io/othello/>

![The board and side panel on a desktop, in dark mode](screenshots/desktop-dark.png)

<img src="screenshots/phone-light.png" alt="The game on a phone in light mode, with a hint ring on the suggested square" width="320">

A free and open source Othello (also known as Reversi) that plays well on a phone, a tablet and a desktop. Play against a computer opponent with five difficulty levels, or with a friend on the same device. It follows the official rules of the World Othello Federation and saves your game on your device so you can pick it up later.

## Features

- **Full official rules:** standard start, flips in all eight directions, forced passes, the game ending when neither side can move, and tournament scoring (empty squares go to the winner).
- **Computer opponent with five levels:** Beginner, Easy, Medium, Hard and Expert. Hard and Expert play the last 12 and 14 squares perfectly.
- **Two players on one device:** pass the phone or tablet back and forth.
- **Play as Black or White** against the computer, and swap colours for a rematch.
- **Legal moves shown** as dots (you can turn them off), with a ghost disc when you hover with a mouse.
- **Undo and redo** as far back as you like, and a **Hint** button that asks the Expert for its best move.
- **Move list** in standard notation (for example `f5d6c3d3c4`) that you can copy and share.
- **Built for every screen:** one column with big touch targets on phones, board and side panel side by side on tablets in landscape and on desktops, and a tighter layout on phones turned sideways.
- **Keyboard play:** arrow keys move around the board, Enter or Space plays, and `U`, `R`, `H`, `N` and `?` run undo, redo, hint, new game and help.
- **Light and dark themes**, flip animations and soft sounds, each of which you can switch off. It also respects your device's reduced-motion setting.
- **Accessible:** every square is a labelled button and each move is announced to screen readers.
- **Installable:** add it to your home screen and it opens like an app.

## How to play

Black moves first. On your turn, place a disc so that one or more of your opponent's discs lie in a straight line (across, up and down, or diagonally) between the new disc and another disc of yours. All of those discs flip to your colour, in every direction at once.

- A move must flip at least one disc. If you can't flip anything anywhere, you pass; if you can, you must move.
- Only lines through the disc you just placed flip. Flipped discs never set off more flips.
- The game ends when neither player can move. The player with more discs wins, and any empty squares are added to the winner's score.

The game has a full illustrated rules page with strategy tips: tap the **?** button.

## How the computer plays

The AI runs in a Web Worker, so the board stays smooth while it thinks. It uses an alpha-beta search with iterative deepening and a time limit, and judges positions the way strong players do: corners, mobility (how many moves each side has), frontier discs, stable edges and, near the end, the disc count. Squares next to an empty corner count against it. In the last part of the game it stops estimating and solves the position exactly.

| Level | How it plays |
| --- | --- |
| Beginner | Looks one move ahead with lots of randomness. |
| Easy | Looks two moves ahead and still makes mistakes. |
| Medium | Reads four moves ahead; plays the last 10 squares perfectly. |
| Hard | Searches about eight moves ahead in about a second; plays the last 12 squares perfectly. |
| Expert | Thinks for about two seconds and searches deeper; plays the last 14 squares perfectly. |

## Running it yourself

You need Node.js 22.18 or newer.

```bash
npm ci          # install exactly what package-lock.json lists
npm run dev     # start a local server with live reload
npm test        # run the rules and AI tests
npm run build   # type check, then build the site into dist/
```

The rules live in [`src/engine/rules.ts`](src/engine/rules.ts) and have no browser code, so they're easy to reuse. The tests check them against the official rules and against the published move-generation counts (perft) for the starting position, and check the endgame solver against brute force.

Every pull request runs the tests and the build. Every push to `main` deploys the site to GitHub Pages.

## Built with

React 19, TypeScript and Vite. No other runtime libraries, no tracking and no ads.

## License

Copyright (C) 2026 Kevin Bell.

This program is free software: you can redistribute it and/or modify it under the terms of the [GNU Affero General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

Othello is a registered trademark of MegaHouse. This project is independent and not affiliated with or endorsed by MegaHouse. It follows the published rules of the World Othello Federation.

--------------------------------------------------------------------------------------------------------------------------
== We're Using GitHub Under Protest ==

This project is currently hosted on GitHub.  This is not ideal; GitHub is a
proprietary, trade-secret system that is not Free and Open Source Software
(FOSS).  We are deeply concerned about using a proprietary system like GitHub
to develop our FOSS project. I have a [website](https://bell-kevin.github.io/) where the
project contributors are actively discussing how we can move away from GitHub
in the long term.  We urge you to read about the [Give up GitHub](https://GiveUpGitHub.org) campaign 
from [the Software Freedom Conservancy](https://sfconservancy.org) to understand some of the reasons why GitHub is not 
a good place to host FOSS projects.

If you are a contributor who personally has already quit using GitHub, please
email me at **bellKevin@pm.me** for how to send us contributions without
using GitHub directly.

Any use of this project's code by GitHub Copilot, past or present, is done
without our permission.  We do not consent to GitHub's use of this project's
code in Copilot.

![Logo of the GiveUpGitHub campaign](https://sfconservancy.org/img/GiveUpGitHub.png)

<p align="right">(<a href="#readme-top">back to top</a>)</p>
