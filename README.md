# Vowel Mines

A word minesweeper where every vowel is a mine. Unlimited boards in English and Spanish, any grid from 4x4 to 10x10, and it works offline once installed.

## Install

Open the site once while online, then:

- **iPhone or iPad:** in Safari, tap Share, then Add to Home Screen.
- **Android:** in Chrome, tap the menu, then Add to Home screen or Install.

## Change it

Edit the files in `src/`, then run `node src/build.cjs` to rebuild `index.html` and `sw.js`.

## Credits

- English words: derived from SCOWL, copyright 2000-2016 by Kevin Atkinson. The full notice is at the top of `index.html`.
- Spanish words: derived from [an-array-of-spanish-words](https://www.npmjs.com/package/an-array-of-spanish-words) (MIT, copyright 2016 Zeke Sikelianos), filtered with [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave (CC BY-SA 4.0). Accents were removed from vowels and the list was filtered by length and frequency.
