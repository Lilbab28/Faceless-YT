# The Moon Is Running Away From Us — 5-Minute Seedance 2.0 Prompt Pack

Paste-ready production kit. Generate every shot in the Higgsfield web UI (your free
unlimited Seedance 2.0 4K allowance works there; it is **not** spendable via the API).

- **Runtime:** 39 shots × 8s = 5:12 raw → ~5:00 after trimming heads/tails in the edit
- **Narration:** ~700 words at ~150 wpm
- **Cost:** 39 generations against your 476 free gens — leaves ~437 for retakes

---

## 1. UI settings — set these once, keep them for all 39

| Control | Value | Why |
|---|---|---|
| Model | **Seedance 2.0** | — |
| Resolution | **4K** | forces `std` mode automatically |
| Duration | **8s** | reliable; 15s drifts and loses composition |
| Aspect | **16:9** | YouTube landscape |
| Audio | **Off** | you're laying your own VO + music; 39 clips of unrelated AI ambience will not cut together |
| Bitrate | **High** | you're grading and re-encoding, protect the highlights |
| Genre | **Drama** (or Auto) | Epic pushes it toward trailer-cut motion, which fights the calm read |

**Consistency trick:** generate **Shot 16** first (the giant-Moon hero). When you get a
version you love, feed that clip back in as an `image_reference` / start-frame donor on the
other space shots. Seedance 2.0 is reference-driven — that's what keeps 39 clips looking
like one film instead of 39 stock videos.

---

## 2. The style block — append to EVERY prompt

Copy this and paste it at the end of each shot prompt, unchanged:

```
Style: cinematic astronomical documentary, photorealistic, anamorphic widescreen, deep
indigo-black and warm amber palette, volumetric haze, shallow depth of field, subtle 35mm
film grain, slow deliberate camera motion, natural light only. No text, no captions, no
titles, no logos, no watermarks, no visible human faces.
```

A note on look: I deliberately did **not** write these toward the reference channel's flat
vector animation. That look is their trade dress, it's the thing viewers recognise as
theirs, and a diffusion video model renders it badly anyway — you'd get wobbly, half-melted
vector shapes. Photoreal cosmic cinematography is what this model is genuinely excellent at,
and it gives your channel its own identity while keeping the reference channel's real
asset: the *writing* — hook, mechanism, twist, second-person landing.

---

## 3. The narration script

Record this as one continuous read (or one TTS pass), then cut the picture to it. Calm,
warm, unhurried. Never rush the short sentences — the silence is doing work.

> Tonight, the Moon will rise like it has every night of your life. Same face. Same size.
> The most reliable object you have ever known.
>
> It is also leaving.
>
> Right now, it is drifting away from Earth at three point eight centimetres a year. About
> the speed your fingernails grow. Over a human lifetime, it retreats about three metres —
> a little higher than a basketball hoop.
>
> That sounds harmless. It is not. The Moon has been quietly switching itself off for four
> and a half billion years.
>
> Start with the tides. The Moon pulls harder on the near side of Earth than the far side.
> That difference stretches the oceans into two bulges, and Earth rotates through them.
> Twice a day, the sea climbs the beach — because there is a rock a third of a million
> kilometres away, tugging.
>
> Tides are not decoration. Shallow coastal ecosystems run entirely on a clock the Moon
> winds.
>
> Then there is the tilt. Earth leans twenty-three degrees, and that lean is the only reason
> you have seasons. Mars has no large moon, and its tilt swings wildly. Ours holds steady.
> That is the Moon's doing.
>
> Four and a half billion years ago, something the size of Mars hit the young Earth. The
> collision threw a ring of vaporised rock into orbit. It cooled. It clumped. Within a
> geological blink, it became the Moon.
>
> And it was close. Roughly twenty thousand kilometres out. Today it sits at three hundred
> and eighty-four thousand.
>
> A Moon that close does not look like a light. It looks like a wall.
>
> Tidal force falls off with the cube of distance. Early tides did not lap the shore — they
> surged hundreds of metres inland. Earth spun faster then, too. A day may have been five
> hours long. Sunrise to sunrise in less time than a workday.
>
> So why is it leaving? Because Earth is pushing it.
>
> Earth spins once a day. The Moon takes twenty-seven. So friction drags the tidal bulge
> slightly ahead of the Moon. That misaligned bulge is extra mass, sitting in front of it.
> And it pulls. Constantly. Forever.
>
> Tugging it forward lifts the Moon into a higher orbit. And it drags back on Earth, slowing
> our spin. Our planet is spending its own rotation to launch its moon.
>
> Apollo astronauts left mirrors on the surface. We fire lasers at them. The Moon is leaving
> — and we have watched it happen.
>
> So run the clock forward. In about six hundred million years, something small and
> irreplaceable ends.
>
> The Sun is four hundred times wider than the Moon, and four hundred times further away.
> The discs match exactly. Slide the Moon out, and it can never cover the Sun again. Every
> total eclipse in history happened inside one narrow window.
>
> Humans evolved inside that window. Our descendants will read about totality the way we
> read about animals we drove extinct.
>
> Further out, the tides flatten. The stabiliser fades. Earth's lean begins to wander — a
> world whose climate has no memory. And at the end, Earth slows until it spins as fast as
> the Moon orbits. Two worlds locked, facing each other, still.
>
> Except it never happens.
>
> Reaching that endpoint takes about fifty billion years. The Sun leaves the main sequence
> in five. It swells into a red giant and takes the question off the table. Earth and its
> Moon never finish. The stage burns down.
>
> We just built four minutes of dread out of a process the universe cancels before it lands.
>
> Which leaves something stranger than fear. You are alive during the window. Not the
> beginning, when the Moon hung over molten rock. Not the end, when it is a distant grey
> coin.
>
> You are here for the part where the tides still climb the beach twice a day. Where the Sun
> and the Moon are the same size in the sky, so that once in a while, everyone stops and
> looks up.
>
> None of it was arranged for you. But you get to stand inside it.
>
> Go outside tonight and look at it while it's still this close.

---

## 4. The 39 shots

Each block: timecode · the VO line it carries · the prompt to paste (then the style block).

### HOOK — 0:00–0:40

**S01 · 0:00** — *"Tonight, the Moon will rise like it has every night of your life. Same face. Same size."*
```
A full moon rising behind a black silhouetted mountain ridgeline, hard-lit and clinically
sharp against a starless deep blue sky. The camera holds almost perfectly still, drifting
upward a few degrees to follow it. Cold moonlight rims the ridge. Absolute stillness, no
clouds, no wind.
```

**S02 · 0:08** — *"The most reliable object you have ever known." … "It is also leaving."*
```
Slow relentless push straight in toward the full moon until it fills the entire frame,
craters and maria resolving in fine detail, the limb crisp against black. No stars. The
surface is grey, dusty, indifferent. The push never stops or eases.
```

**S03 · 0:16** — *"Right now, it is drifting away from Earth at three point eight centimetres a year."*
```
Wide orbital view from deep space: Earth on the left as a blue crescent, the Moon small on
the right, vast black emptiness between them. The camera tracks laterally right, very
slowly, widening the gap between the two bodies. Sunlight rakes in from screen left.
```

**S04 · 0:24** — *"About the speed your fingernails grow. Over a human lifetime, it retreats about three metres."*
```
Extreme macro of human fingertips resting against dark fabric, lit by cold blue window
light, fingernails filling most of the frame in razor-thin focus. Almost imperceptible
movement. Dust motes drift through the light. No face, no arms, hand only.
```

**S05 · 0:32** — *"That sounds harmless. It is not. The Moon has been switching itself off for four and a half billion years."*
```
Low skimming flight a few metres above the lunar surface at the terminator line, long black
shadows stretching from every crater rim, the sunlit ridges blindingly bright. The camera
glides forward steadily. Pure grey regolith, absolute black sky above.
```

### ACT 1 — WHAT IT DOES FOR YOU — 0:40–1:28

**S06 · 0:40** — *"Start with the tides. The Moon pulls harder on the near side of Earth than the far side."*
```
High aerial drone shot descending toward a wide empty coastline at dusk, dark water breathing
in and out over flat wet sand that mirrors an amber sky. Slow steady descent. Long gentle
swells, no people, no boats, no structures.
```

**S07 · 0:48** — *"That difference stretches the oceans into two bulges, and Earth rotates through them."*
```
Ocean surface at night shot from just above the waterline, a huge low moon hanging directly
ahead on the horizon laying a broken silver road across the swell. The camera rises slowly
off the water. Heavy, glassy, unhurried waves.
```

**S08 · 0:56** — *"Twice a day, the sea climbs the beach — because there is a rock a third of a million kilometres away, tugging."*
```
Locked-off time-lapse of the tide climbing a dark pebble beach, water advancing steadily up
the frame over stones, moonlight glinting on the wet edge. The camera does not move. The
waterline creeps toward the lens. Cold blue night, deep shadows.
```

**S09 · 1:04** — *"Tides are not decoration. Shallow coastal ecosystems run entirely on a clock the Moon winds."*
```
Macro shot inside a shallow tidal rock pool, anemones and seaweed swaying as water drains
away around them, revealing barnacled stone. The camera pushes in low across the surface.
Refracted light dances on the rock. Rich greens and wet blacks.
```

**S10 · 1:12** — *"Then there is the tilt. Earth leans twenty-three degrees, and that lean is the only reason you have seasons."*
```
Earth seen whole from deep space, visibly tilted on its axis, the terminator line cutting
across continents, polar ice bright at the top. The camera orbits slowly around it from left
to right. Thin blue atmospheric halo against black.
```

**S11 · 1:20** — *"Mars has no large moon, and its tilt swings wildly. Ours holds steady. That is the Moon's doing."*
```
Mars in space, rust-orange and dry, a planet-wide dust storm smearing across its face, the
polar cap small and dirty white. The camera tumbles very slightly, an unsteady drifting
rotation. Harsh unfiltered sunlight, no atmosphere glow.
```

### ACT 2 — THE ANCIENT MOON — 1:28–2:24

**S12 · 1:28** — *"Four and a half billion years ago, something the size of Mars hit the young Earth."*
```
The young Earth as a molten world, cracked orange magma seas glowing through a black crust,
no oceans, no continents. A dark planet-sized body drifts into frame from the right,
silhouetted, closing. The camera holds wide and still. Ominous, enormous scale.
```

**S13 · 1:36** — *"The collision threw a ring of vaporised rock into orbit."*
```
A titanic planetary impact seen from space: a colossal spray of white-hot molten rock
erupting off the limb of a glowing planet into black vacuum, debris arcing outward in
sheets. The camera pulls back fast, then slows. Blinding core, deep shadow.
```

**S14 · 1:44** — *"It cooled. It clumped. Within a geological blink, it became the Moon."*
```
A dense glowing ring of orbiting rubble encircling a molten planet, cooling from white to
orange to dull red, fragments colliding and merging into larger bodies. The camera tracks
slowly along the plane of the ring. Embers and dust everywhere.
```

**S15 · 1:52** — *"And it was close. Roughly twenty thousand kilometres out. Today it sits at three hundred and eighty-four thousand."*
```
A newly formed moon, still faintly glowing along its cracks, hanging shockingly close to a
molten planet that fills the lower third of frame. The camera drifts upward past the moon.
Heat haze, ash, and raw orange light from below.
```

**S16 · 2:00 · HERO SHOT** — *"A Moon that close does not look like a light. It looks like a wall."*
```
Ground-level view across a black volcanic lava plain toward the horizon, where an enormous
cratered moon fills a third of the entire sky, so close its surface detail is fully
resolved. The camera tilts slowly up its face. Molten fissures glow at the viewer's feet.
Overwhelming, oppressive scale.
```

**S17 · 2:08** — *"Tidal force falls off with the cube of distance. Early tides did not lap the shore — they surged hundreds of metres inland."*
```
A colossal wall of dark water sweeping across bare rock toward the camera, hundreds of
metres high, spray shearing off its crest, no vegetation and no life anywhere. The camera
holds low and static as it approaches. Grey-green water, black stone, violent.
```

**S18 · 2:16** — *"Earth spun faster then, too. A day may have been five hours long."*
```
Time-lapse across a barren primordial rock landscape as the sun rips across the sky far too
fast, shadows swinging around in seconds, day flashing to night and back repeatedly. The
camera creeps forward slowly. Stark, strobing, disorienting.
```

### ACT 3 — THE MECHANISM — 2:24–3:12

**S19 · 2:24** — *"So why is it leaving? Because Earth is pushing it."*
```
Earth from space, rotating steadily, oceans catching a hard specular glint of sunlight that
sweeps across the surface as it turns. The camera holds locked and centred. Clean, precise,
diagrammatic clarity in photoreal light.
```

**S20 · 2:32** — *"Earth spins once a day. The Moon takes twenty-seven. So friction drags the tidal bulge slightly ahead of the Moon."*
```
Earth from space with its oceans visibly swollen into a subtle elongated bulge, the water
stretched slightly off-axis from the small moon visible at frame right. The camera slowly
orbits to reveal the offset. Cold starlight, deep black.
```

**S21 · 2:40** — *"That misaligned bulge is extra mass, sitting in front of it. And it pulls. Constantly. Forever."*
```
Tight view on Earth's ocean limb against black space, the curved horizon of water bulging
outward, the distant moon small and bright beyond it. The camera pushes in slowly along the
curve. Blue atmospheric scattering at the edge.
```

**S22 · 2:48** — *"Tugging it forward lifts the Moon into a higher orbit. And it drags back on Earth, slowing our spin."*
```
The Moon in its orbit seen against a field of stars, drifting steadily away from the camera
into deeper black, becoming visibly smaller as it goes. The camera holds still and lets it
recede. Cold, quiet, inexorable.
```

**S23 · 2:56** — *"Our planet is spending its own rotation to launch its moon."*
```
Earth rotating from a high polar vantage, cloud systems wheeling slowly around the pole,
the terminator sweeping across the ice. The camera holds. The rotation feels heavy and
laboured. Deep blue and white, faint aurora at the edge.
```

**S24 · 3:04** — *"Apollo astronauts left mirrors on the surface. We fire lasers at them. The Moon is leaving — and we have watched it happen."*
```
Night exterior of a mountaintop observatory dome, a thin brilliant green laser beam lancing
from its aperture straight up into a star-filled sky toward the moon. The camera cranes up
alongside the beam. Cold air, sharp stars, no people.
```

### ACT 4 — THE ESCALATION — 3:12–4:00

**S25 · 3:12** — *"So run the clock forward. In about six hundred million years, something small and irreplaceable ends."*
```
The sun and the moon in the same daytime sky, the moon a pale ghost disc drifting toward the
sun's glare, thin high cloud between them. The camera slowly pans from moon to sun. Washed
blue-white, lens bloom.
```

**S26 · 3:20** — *"The Sun is four hundred times wider than the Moon, and four hundred times further away. The discs match exactly."*
```
Totality: a perfect black disc covering the sun with the white corona streaming outward in
delicate filaments, the sky around it deep twilight blue, horizon glowing amber in every
direction. The camera holds absolutely still. Breathtaking, silent.
```

**S27 · 3:28** — *"Slide the Moon out, and it can never cover the Sun again. Every total eclipse in history happened inside one narrow window."*
```
An annular eclipse: the moon's disc too small to cover the sun, leaving a blazing unbroken
ring of fire against a dark sky. The camera pushes in very slightly. Harsh, brilliant,
clinical. The ring never closes.
```

**S28 · 3:36** — *"Humans evolved inside that window. Our descendants will read about totality the way we read about animals we drove extinct."*
```
Silhouettes of a small crowd standing on an open hillside, all facing away from camera and
tilted upward toward a darkened sky, backlit by the amber glow of a horizon during totality.
The camera drifts slowly behind them. Faces never visible.
```

**S29 · 3:44** — *"Further out, the tides flatten. The stabiliser fades. Earth's lean begins to wander — a world whose climate has no memory."*
```
Earth from space slowly tipping over on its axis across the shot, ice sheets visibly
spreading down from the poles toward the equator as it leans. The camera orbits slowly in
the opposite direction. Beautiful and deeply wrong.
```

**S30 · 3:52** — *"And at the end, Earth slows until it spins as fast as the Moon orbits. Two worlds locked, facing each other, still."*
```
Two worlds in deep space facing each other across black emptiness, both perfectly
motionless, dimly lit by a distant small sun. The camera drifts backward between them,
very slowly. Cold, dead, absolutely static. Nothing turns.
```

### THE TWIST — 4:00–4:32

**S31 · 4:00** — *"Except it never happens."*
```
Pure black space with a single small distant moon at the centre of frame, dimly lit, utterly
alone. The camera does not move at all. Empty, quiet, held far longer than feels comfortable.
```

**S32 · 4:08** — *"Reaching that endpoint takes about fifty billion years. The Sun leaves the main sequence in five."*
```
The sun's surface in extreme close detail, granulated convection cells churning, enormous
prominences arcing off the limb into black. The camera pulls back steadily to reveal the
whole disc. Searing orange-white, violent motion.
```

**S33 · 4:16** — *"It swells into a red giant and takes the question off the table. Earth and its Moon never finish. The stage burns down."*
```
A vast bloated red giant star swelling to fill most of the frame, its dull crimson surface
roiling, small inner planets silhouetted as black specks against the wall of fire. The
camera drifts slowly across the star's face. Suffocating scale.
```

**S34 · 4:24** — *"We just built four minutes of dread out of a process the universe cancels before it lands."*
```
The scorched surface of a dead airless planet, cracked black rock lit dull red from a huge
swollen sun low on the horizon. The camera moves slowly across the ground. Ash, heat
shimmer, no water, no life.
```

### RESOLUTION — 4:32–5:12

**S35 · 4:32** — *"Which leaves something stranger than fear. You are alive during the window."*
```
A single distant human silhouette standing on a grassy hilltop at night, seen from far
behind, facing a large low moon on the horizon. The camera is completely static for the
first time. Warm grass, cool moonlight, gentle wind.
```

**S36 · 4:40** — *"Not the beginning, when the Moon hung over molten rock. Not the end, when it is a distant grey coin."*
```
A small pale moon, distant and diminished, hanging in a washed-out sky above a quiet empty
plain at dusk. The camera drifts backward almost imperceptibly. Muted, faded, elegiac
colours. Nothing dramatic happens.
```

**S37 · 4:48** — *"You are here for the part where the tides still climb the beach twice a day."*
```
Warm evening beach at low tide, gentle water sliding up wet sand and retreating, the sky
gold and pink, a faint moon already visible high above. The camera glides slowly along the
waterline. Calm, ordinary, beautiful.
```

**S38 · 4:56** — *"Where the Sun and the Moon are the same size in the sky, so that once in a while, everyone stops and looks up."*
```
Totality again, seen from behind a scattering of silhouetted figures on open ground, the
corona blazing white above them, amber sunset light glowing all around the horizon. The
camera rises slowly above the crowd. Reverent, hushed.
```

**S39 · 5:04** — *"None of it was arranged for you. But you get to stand inside it. Go outside tonight and look at it while it's still this close."*
```
A long continuous pull back from a moonlit landscape into the sky, rising away from the
ground until only the moon remains centred in black. The camera retreats steadily and never
stops. The moon holds, alone, until the frame is empty around it.
```

---

## 5. Post-production

1. **Lay the VO first.** Cut the picture to the read, not the other way round. Shot lengths
   are targets — trim heads and tails to land the runtime at 5:00.
2. **Music:** ambient minor pad, patient through Acts 1–3. Percussion enters at S25 and
   builds. **Everything drops out at S31** ("Except it never happens"). Resolution is one
   warm sustained pad, no drums.
3. **Silence:** two full seconds of nothing on the first totality frame (S26). That silence
   outperforms any music cue in the video.
4. **Grade for consistency.** 39 separate generations will drift in colour temperature. One
   LUT across the whole timeline pulls them into a single film.
5. **Retention checkpoints** — if you cut anything, protect these: 0:10 ("It is also
   leaving"), 2:00 (the wall-of-Moon hero), 3:20 (the eclipse coincidence), 4:00 (the twist).

## 6. Titles & thumbnail

| Title | Thumbnail |
|---|---|
| **The Moon Is Running Away From Us** | Earth with a Moon mid-escape, motion trail |
| **The Moon Is Leaving — What Happens To Earth?** | The S16 hero frame: Moon filling the sky over lava |
| **We Are Alive During The Only Era With Eclipses** | Totality with a hard `600,000,000 YEARS LEFT` overlay |

First is safest. Third is the highest-ceiling, highest-variance pick — it's the most novel
claim in the video and the least obvious from the title, which cuts both ways.

## 7. Fact-check before you record

- **3.8 cm/yr is not a constant.** It's unusually high right now because of present-day
  ocean-basin geometry. A linear rewind puts Moon formation far too recent — the script says
  "roughly" and "best estimates" deliberately. Don't tighten it.
- Early-Moon distance (~20,000 km) and the 5-hour day are **model-dependent ranges**, not
  measurements.
- Obliquity-without-a-Moon: older work said near-total chaos, newer work argues for a more
  modest range. "Swings wildly" is about as far as the evidence goes for Mars; keep Earth's
  counterfactual vague.
- Last total eclipse is commonly cited ~600 Myr, with estimates running to ~1 Gyr.
- Full tidal locking (~50 Gyr) vs. the Sun's main-sequence exit (~5 Gyr) — this is the twist
  and it needs to be airtight. Link a source doc in the description; on this kind of channel
  that's not optional, it's the whole credibility model.
