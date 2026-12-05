# FlipSign

A ten-reel split-flap display for a Raspberry Pi or a browser. Each reel starts at a random character and rotates forwards through 0–9, A–Z and space. Short messages are padded on the right with spaces. Independent start delays and slightly different speeds give the board a staggered mechanical rhythm.

## Run

Serve this directory with `python3 -m http.server 8000` and open http://localhost:8000 in a browser. On an iPad on the same network, open port 8000 on the Pi's IP address. Enter a message of up to ten characters and tap **Update board**. The sound starts after that interaction. The WAV picker also lets you audition a replacement single-clack recording.

## Audio

`split-flap-clack.wav` is a trimmed, gain-adjusted excerpt from [Split Flap Display by ngruber](https://freesound.org/people/ngruber/sounds/261244/), released under CC0.
