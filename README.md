# Team Builder (GeorgiaPlayEvents)

A fast, tile-based team builder for **Pokémon Champions VGC (Regulation M-D)** that outputs a
standard Pokémon Showdown paste.

Live: <https://pizzacatz.github.io/pokemon-teambuilder/>

- **Whole team on the left.** Six fixed cards show every set (item, ability, moves, alignment, final stats) with a green check when it is
  complete and legal, or a yellow warning when something is missing or illegal. Drag cards to reorder them.
- **Six clicks for a full team.** After you fill an empty slot the picker moves to the next empty one.
- **One click adds a complete Pokémon.** Picking a Pokémon fills the most common build (ability, item, Stat Points, alignment, four moves)
  from Smogon usage stats. Respects Item Clause. Mega tiles pick the base Pokémon plus its Mega Stone.
- **One full list at a time**, all in the same row style and text size: all Pokémon, all of a Pokémon's moves, or all items, sized to fit the screen (moves and items normally fit on one page).
  Switch with the Pokémon / Moves / Items buttons or by clicking the sprite, a move or the item on a card.
- **One-click swaps.** A new move fills an empty slot, else replaces the least-used move you did not pick yourself.
  Click a move on the card first to choose which one is replaced.
- Sort moves by usage, name, power, accuracy or priority; group by type or category; filter by type or category. Items sort by usage or name and group by category.
- **Stat panel on the right**: six Stat Point controls (66 total / 32 per stat) with − / + buttons (click for one point,
  double-click for 0 or the maximum) and an up and a down arrow per stat that set the Stat Alignment.
  Raised stats show green and lowered stats red, on the panel and on the team cards.
- Click the ability on a team card to switch to the Pokémon's next ability.
- **Undo**: every change can be taken back with Ctrl+Z, and replacing or removing something shows an Undo button.
- **Saved teams**: name and save teams in this browser, then load or delete them from the Teams button, which also shows when the loaded team has unsaved changes.
- The stat panel shows the selected Pokémon's Showdown paste live, with its own Copy button.
- Import/export Showdown pastes, share links, and auto-save to localStorage.
- Lists fill each column top to bottom and turn sideways in whole pages: use the first / previous / next / last buttons, the mouse wheel, PageUp/PageDown, or Home/End.
- Keyboard: just start typing to filter, press Enter for the first match, use keys `1`–`6` for team slots, and right-click a move on a card to clear it.

No framework and no build step on the client: plain HTML/CSS/JS, one JSON file, and two WebP sprite sheets.

## Data

`scripts/build_data.py` builds `data/data.json` and `img/*.webp` from:

- the local [champions_logic](https://github.com/pizzacatz/champions_logic) SQLite DB (M-D legality, learnsets, stats) and its sprites
- Smogon usage stats (`gen9championsvgc2026regmd`, falling back to `regmc` until M-D stats are published)
- For Pokémon with no current usage: older Champions regulations / all-ratings ladders, then Scarlet/Violet VGC
  (Reg F, I, G; EVs converted to SP as `(EV+4)//8`, capped at 32 each / 66 total). If one of the top-4 moves or the top item
  isn't available in Champions, that slot is left blank instead of being replaced.

```sh
python3 scripts/build_data.py
```

Pokémon and item images © Nintendo / Game Freak / The Pokémon Company. Fan project, not affiliated.
