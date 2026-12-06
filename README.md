# FlipSign

A configurable split-flap display for a Raspberry Pi or a browser. The board starts with one row of ten reels. Reels rotate forwards through 0–9, A–Z and space, with extra characters added when the Design message needs them. Independent start delays and slightly different speeds give the board a staggered mechanical rhythm.

## Design

Open **Design** to set the board width and height, rows and columns, and the minimum and maximum for each axis. The allowable grid is the intersection of those limits and the cell sizes that fit the designed board. The board fills the browser window beneath the header. Cards resize with the window and the display scrolls if the configured grid would require cards smaller than 30 × 34 CSS pixels.

Enter one line of text per row. The editor rejects input that exceeds the selected rows or columns. Extra cells display spaces. Every application starts the reels at fresh random characters so repeated messages animate too. Apply a font and colours to the cards and choose Original, Soft, Heavy, Silent, or a short uploaded recording. The soft and heavy variants are derived from the bundled recording. An uploaded clack is available until the tab reloads.

Cards currently contain text and appearance data. Future image and video cards can add content renderers to the shared full-card surface used by both halves of a reel. Moving media will also need a shared frame or playback clock for the two halves.

## Run

Serve this directory with `python3 -m http.server 8000` and open http://localhost:8000 in a browser. On an iPad on the same network, open port 8000 on the Pi's IP address. Open **Design**, enter a message within the grid limits, and tap **Apply design**. The sound starts after that interaction. The Design dialog also lets you preview a replacement single-clack recording.

## Audio

`split-flap-clack.wav` is a trimmed, gain-adjusted excerpt from [Split Flap Display by ngruber](https://freesound.org/people/ngruber/sounds/261244/), released under CC0.
