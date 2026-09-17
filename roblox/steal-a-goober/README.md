# Steal a Goober

A complete, runnable Roblox "steal" game: buy creatures, place them on pedestals
for passive income, and rob other players' bases for theirs.

Everything is generated from code at runtime — the map, the creatures, the UI.
There are no asset IDs, no models to buy and nothing to import, so the whole
project runs from this folder on a zero budget.

---

## Running it

1. **Install [Rojo](https://rojo.space/)** (`cargo install rojo`, or the
   [Roblox Studio plugin](https://create.roblox.com/store/asset/13916111004)).
2. From this folder: `rojo serve`
3. In Studio: open a new baseplate → Rojo plugin → **Connect**.
4. Press Play.

The map builds itself on first run. Nothing needs to be placed by hand.

To publish: File → Publish to Roblox As → set the place to **public**, and make
sure **Enable Studio Access to API Services** is on in Game Settings → Security,
or saving will silently fail in Studio (it works fine on a live server either way).

### Controls

| Action | Input |
| --- | --- |
| Buy from your conveyor | Walk up, hold **E** on the prompt |
| Steal from a base | Walk up to a pedestal, hold the prompt |
| Knock a carrier down | **F** / gamepad **X** / on-screen **HIT** |
| Vault a goober | Hold the prompt on your *own* pedestal |
| Upgrades | **E** or the **SHOP** button |

---

## The loop

```
conveyor roll → buy → place on pedestal → passive income/sec
                                              ↓
        rob someone's base  ←  upgrade  ←  cash
                ↓
        carry it home (slow, visible, anyone can hit you)
```

Carrying is the whole game. A carrier moves at roughly half speed, is announced
to every player on the server, and drops their haul if hit enough times. That
tension is what produces clips, and clips are the marketing budget.

---

## Why it is built this way

Three findings shaped the design:

**1. Roblox rewrote discovery in June 2026 to punish shallow clones.** It used
to approximate retention with 7-day proxies; it now scores day 1, day 2–7 and
day 8–28 separately, explicitly so that games winning attention without
long-term value stop displacing games that deliver it. The bar in a new game's
first 72 hours is roughly **>80% like ratio and >8 minute average sessions**,
which is worth 3–5× the algorithmic impressions in the following week.

That is why the economy is tuned to still have something out of reach at the
two-hour mark, and why the anti-churn systems below exist at all.

**2. The genre's known failure mode is the death spiral.** Get robbed, fall
behind, get farmed, quit. Three systems exist purely to break it:

- **Vault** — a few slots that cannot be stolen from, growing with each
  rebirth, and surviving rebirth. Being robbed stops meaning total loss.
- **Heat** — the higher your income, the brighter your base glows and the
  louder it broadcasts. Leaders become targets automatically, so the rubber
  band pulls without ever punishing anyone directly.
- **Grace** — the first 10 minutes of playtime are unrobbable, plus a short
  immunity after each robbery. This directly protects the day-1 number.

**3. Mechanics are free to copy; identity is not.** The developers of the
genre-defining game have registered copyright and filed multiple lawsuits
against near-identical clones, and reskins that copy names and assets have
publicly flopped. So the loop here is deliberately faithful to what works,
while every creature name, colour and shape is original. **Keep it that way** —
renaming a goober after someone else's character is the one change in this
repo that could actually get the game taken down.

---

## Tuning

Everything lives in [`src/shared/Config.lua`](src/shared/Config.lua). The
load-bearing numbers:

| Knob | Effect |
| --- | --- |
| `Spawner.PriceIncomeMultiple` | Payback time at the bottom tier (45s). |
| `Spawner.PriceRarityGrowth` | **The main brake.** How much more expensive each rarity tier is relative to its income. Lower = the late game runs away. |
| `Upgrades.luck.ValuePerLevel` | How fast good rolls arrive. |
| `Base.SlotCostGrowth` | How long a full board takes. |
| `Rebirth.CostGrowth` | Spacing between prestiges. |
| `Carry.*` | Risk of moving a goober. Lower `WalkSpeed` = more drama, more frustration. |

### Checking your changes

```bash
python3 tests/run.py
```

This runs the real `Config` and `Format` code outside Studio: 67 assertions
plus a 40-player, 2-hour economy simulation reporting time-to-milestone. It
regenerates from the live source every run, so it cannot test stale values.

It needs the [`luau`](https://github.com/luau-lang/luau/releases) binary on
`PATH`. It has already caught three bugs that would have shipped:

- a cold-start deadlock where a new player could never afford anything;
- `Format.Short` stripping trailing zeros, displaying `300K` as `3K`;
- a full base being unable to accept *any* upgrade, capping income at whatever
  you happened to pull first.

Retune and re-run until the milestone table reads the way you want. If
`does not trivially reach $10M/s` fails, the late game is running away again.

---

## Layout

```
src/shared/          Config, Format, Remotes, GooberModel   (server + client)
src/server/Services/
  DataService        Session-locked saving. Read the comments before editing.
  WorldBuilder       Generates the plaza and 8 bases at runtime.
  BaseService        Ownership, income tick, heat, locking, placement.
  GooberService      Conveyor rolls and purchases.
  StealService       Carrying, stealing, mugging, dropped goobers.
  ProgressionService Upgrades, slots, rebirth.
src/client/          HUD, shop, toasts, through-wall markers.
tests/               Balance harness.
```

### Security model

The client draws and asks; it never decides. Stealing, buying and placing all
run through server-handled `ProximityPrompt`s, so the server reads the target
off the prompt's own parent and a client cannot name what it wants. `RequestHit`
carries no target at all — the server picks who is in range from positions it
already replicates. Costs are always re-derived from `Config` server-side, and
every remote is rate limited.

A goober in transit exists in exactly one place and is never written to a save.
That is deliberate: persisting a carried item is how carry-then-disconnect
duplication gets in, and an economy with duplication in it is finished.

---

## Not built yet

Honest scope — the core loop is complete and playable, these are not:

- **Monetization.** No gamepasses or developer products. The obvious first
  three: extra vault slots, a luck multiplier, and a faster conveyor.
- **Audio.** No sounds at all. Roblox's free audio library covers the pickup,
  steal and rebirth stings cheaply, and this is the highest-value hour of
  polish available.
- **Tutorial.** The first 30 seconds currently rely on the prompts being
  self-explanatory. Worth playtesting on someone who has never seen it.
- **Trading, daily rewards, codes, leaderboards.** All standard retention
  furniture in this genre; none are here.
- **Mobile camera tuning.** The UI is touch-sized, but the default camera has
  not been tested on a phone.
