# Team Builder (GeorgiaPlayEvents)

A fast, tile-based team builder for **Pokémon Champions VGC (Regulation M-D)** that outputs a
standard Pokémon Showdown paste.

Live: <https://pizzacatz.github.io/pokemon-teambuilder/>

- **Pokémon tiles**, A–Z by default; sort by usage, Dex, BST or any stat; group by type; filter by type.
  Mega tiles pick the base Pokémon plus its Mega Stone.
- **Auto-fills the most common build** (ability, item, Stat Points spread, alignment, four moves)
  from Smogon usage stats the moment you pick a Pokémon. Respects Item Clause.
- **Move tiles** sorted by usage first; sort by name, power, accuracy, priority or PP; group by type or category.
- **Item tiles** with icons, sorted by that Pokémon's usage; group by category.
- Stat Points (66 total / 32 per stat) with live stats, a one-click Stat Alignment grid, and common-spread chips.
- Drag team slots to reorder them.
- Import/export Showdown pastes, share links, and auto-save to localStorage.
- Tiles fill each column top to bottom and scroll sideways in screen-sized pages: use the first / previous / next / last buttons, the mouse wheel, PageUp/PageDown, or Home/End.
- Keyboard: just start typing to filter, press Enter for the first tile, use keys `1`–`6` for team slots, and right-click a move slot to clear it.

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
