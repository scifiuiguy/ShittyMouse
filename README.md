# SHITTY MOUSE

A GitHub Pages toy that replaces the normal mouse with a polar "raycast" cursor.

The pointer is anchored to the bottom-center of the window. Left/right mouse motion dials the aim angle from 0° to 180°. Up/down mouse motion changes how far the cursor sits from that anchor. The cursor stays inside the window and slides along the edges when a turn would otherwise push it off-screen.

Drag the gem into the drop zone 10 times, following the dotted line from the gem to the drop. Each round awards up to 100 points for staying on that line, for a maximum score of 1000. Small drifts off the line cost points quickly. After the first grab of a round, time over 5 seconds reduces that round's points, down to 10% at 15 seconds. The timer starts on the first grab. Best score and best time are stored in cookies. After a completed game, a Supabase counter records the play. The complete screen shows `SHITTY MOUSE HAS BEEN PLAYED X,XXX TIMES.` only after that counter is above 1,000.

## Play locally

Open `index.html` in a browser, or serve the folder:

```bash
npx --yes serve .
```

READY and GAME COMPLETE use normal mouse movement. Polar mapping and mouse capture start only after PLAY. During a run, the OS mouse is captured so it cannot leave the window. Press Escape or change focus to release it. Click the window to capture it again. Use **FULLSCREEN** or the browser fullscreen control if you want the game to fill the display. **START OVER** returns to the ready prompt.

## Host on GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repo settings, open **Pages**.
3. Set the source to the main branch root.
4. Visit the published URL.

No build step is required.

## Play counter

The live counter uses a Free Supabase project. `supabase-config.js` holds the project URL and publishable key. Players do not sign in.

The page uses the publishable key only. The counter table stays locked; the game can only read or increment the total through the two SQL functions in `supabase/setup.sql`. Stay on the Free plan so usage limits pause the counter instead of creating a bill.
