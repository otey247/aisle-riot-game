# Aisle Riot

A third-person browser game set in The Big Box, an oversized toy store with eight departments around the rocket in Demo Court. A Node.js server runs the match clock, contestants, inventory, cart ownership, combat and construction. AI shoppers fill open slots in a 16-contestant match.

## Run the game

Use Node.js 22.12 or newer and a browser with WebGL 2. The downloadable archive includes the runtime dependencies and game assets. Extract it, open a terminal in the Aisle-Riot folder, and run the following command.

```sh
npm start
```

Open [localhost on port 3000](http://localhost:3000). For a source checkout, run `npm ci` before starting the server. Set the `PORT` environment variable to use another port.

## Play

Select **Toy Run** to collect the most sealed packages before the buzzer. Each package scores one point in your tote, tagged cart or display bin. Bulk determines how many boxes fit. Parked carts keep scoring and can be stolen.

Select **Last Shopper Standing** to play with one life. Department pairs close in stages. The final safe area contracts beneath the rocket. Eliminated shoppers can spectate.

For a guided first round, open **Field Guide** and select **Play practice aisle**. Sweep two games, unpack a brick tub into a wall, reclaim your cart and follow the stripe to the rocket.

Open **Locker** to try Dino Dash, Puddle Duck, Box Bot or Moon Hopper. Use **View back** to see the costume from the cart camera. Save your profile to wear it in both modes and in shared rooms. The cart tag color is a separate choice.

In either competitive mode, look for spinning demo weapons on the purple pads around the rocket. Release the cart and grab one to equip it immediately. On foot, connect two quick punches to chain into a two-handed shove. Bracing lets you shove immediately. In a cart, build speed and ram another shopper, or hit a loaded cart broadside to spill prizes. Your final receipt tallies cart rams and knockouts.

The match HUD follows your last input and shows controller buttons for grabbing, fighting and cart handling. If your browser reports a generic controller, choose Xbox or PlayStation under **Settings → Controller prompts**.

Cart rams, landed punches, and incoming hits vibrate controllers that expose haptics to the browser. Adjust **Controller rumble strength** in Settings. **0%** turns it off.

## Default controls

| Action | Input |
| --- | --- |
| Move or drive | WASD |
| Look | Click the arena for mouse look, drag to look, or use arrow keys |
| Grab, sweep, load, retag or place a build | E, held for timed actions |
| Release or regrip your cart | F |
| Dash | Shift |
| Dodge, vault a low wall or brake | Space |
| Brawl (hold to chain hits) or use equipped gear | Left mouse |
| Brace or aim | Right mouse |
| Open inventory | Q |
| Equip or holster your gadget | 1 |
| Rotate a build or reload | R |
| Cancel a build preview | X |
| Swap camera shoulder | C |
| Standings and floor plan | Tab and M |
| Match menu | Escape |

To play entirely with a controller, open the game in its own browser tab and press a face button to wake the controller. Start Match is the default lobby action. Move the highlight with the D-pad or left stick, select with A (PlayStation ✕) and go back with B (○). The bumpers cycle through every control in order. Left and right adjust sliders and round length. Select a room-code or name field to open the on-screen keypad. Menu/Options opens the match menu.

Touch controls provide movement, drag-to-look and action buttons. A standard gamepad supports both sticks, A to interact, B to dodge, the triggers to use or brace, LB for inventory and RB to release the cart. Settings include keyboard bindings, hold toggles, HUD scale, camera shoulder, camera shake, damage flash, volume and optional spoken PA calls.

## Play together

Choose **Match Options → Create room** and start a match. The match menu shows a six-character room code. Other players on the same server can choose **Match Options → Join room** and enter the code. A private Toy Run can last 5, 10 or 15 minutes. Quick matches use ten minutes.

The server listens on all interfaces. On a LAN, players can open the host computer's network address and game port. The Cloud preview in the conversation is associated with the owner's environment. Everyone in a shared match needs access to the same running server.

WebSocket delivers live snapshots. HTTP polling supports connections where WebSocket is unavailable. Refreshing the page offers a 20-second reconnect window. Match state lives in server memory. The locker, settings and completed match statistics persist in the browser.

## Verification

```sh
npm test
```

The simulation tests cover scoring, storage capacity, competing retags, interrupted interactions, gear, construction, bin destruction, respawns, closure damage, the final buzzer and the practice sequence.

With the game server running, use `node tests/controller.browser.mjs` to run the controller-only browser test. Set `CHROME_BIN` to an installed Chromium executable or install Chromium with Playwright.

## Assets

Four original child shoppers wear hand-modeled dress-up costumes. The same rigged models appear in matches and locker portraits. Weighted sleeves, two-handed cart grips, blinking eyes and animated costume pieces follow the shopper's movement. Three.js renders the wire carts, stocked shelving, industrial roof and skylight over Demo Court. The floor combines baked fixture lighting and shelf shadows with view-dependent reflections. The lobby artwork and merchandise illustrations were generated for this game. Game audio uses Web Audio. Optional PA speech uses the browser's speech synthesis.

Three.js and ws use the MIT license. Anton, Barlow, Barlow Condensed and IBM Plex Mono are distributed through Fontsource under the SIL Open Font License. The download includes their license files.
