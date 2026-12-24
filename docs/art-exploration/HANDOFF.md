# Art direction exploration: handoff to Astra

**From** Pluck director (Claude) → **To** Astra, using GPT Image
**Branch** `claude/admiring-mccarthy-5ttrt3` in `TmTvrn/pluck` · **Folder** `docs/art-exploration/`
**State** Twelve references and prompts ready. No pictures generated yet.

## The job

Steven does not like Pluck's present look. Generate twelve pictures that each imagine a *different*, far more beautiful game. We are choosing a direction, so range matters more than consistency.

He wants: **saturated colour, eye candy, delight, vibrant gameplay, wonder and whimsy**, and for the image model to **invent interesting gameplay** we have not thought of. Transform the reference. A picture that looks like a nicer render of the screenshot has failed.

![All twelve references](refs/contact-sheet.jpg)

## What the game is

You are a spinning top with blades, about the size of a teacup in a landscape. You roam wide, soft worlds, ram and fling things, and break into living fortresses.

Something enormous wants everything to hold still. It is not evil, only frightened of losing things. Its organs have settled across the land, and each has wrapped itself in rings to keep what it loves. Crystals in those rings are captured motions: a push, a split, a burst. Around each creature the land has stopped. Break the rings, reach the middle, and the place starts to move again. **To spin is to be alive.**

| Creature | Is | Behaves |
|---|---|---|
| Looker | an eye | watches you, and whatever it looks at wakes up and fires |
| Listener | an ear | answers noise; its walls spiral inward |
| Gulper | a mouth | breathes everything in, then blows it out |
| Throb | a heart | pumps through tubes to chambers around it |
| Clutch | a hand | five fingers that sweep, slam and grab |
| The Still | all of them | one great pale creature that colour floods back into |

Things Steven loves: the spinning character, creatures inside concentric rings, springs, streams of water and fire, things breaking into satisfying pieces, chain reactions that shower you with reward.

## How to run it

1. One fresh chat per picture. Attach **only** the reference named, then paste its prompt as is. Each prompt is one paragraph.
2. Landscape, at the largest size offered. **One run per prompt, twelve in all.** Ask Steven before any retry or extra picture.
3. Do the six `a` pictures first, then the six `b`.
4. Stop and report any sign-in, quota, billing or terms screen. Never accept or pay.
5. Do not even out the set or carry a style from one picture to the next.

Save each untouched original here, never overwriting:

```
results/<id>.png        for example results/looker-a.png
results/<id>.txt        the exact prompt sent, model, settings, size, date
results/contact-sheet.jpg   all of them, small, labelled by id
results/NOTES.md        see below
```

## Check each picture

Open the real file. It passes if:

- [ ] At thumbnail size it could not be mistaken for any other in the set, or for its reference.
- [ ] The colour is rich, with somewhere quiet for the eye to rest.
- [ ] You can find the player in a second, and see where the danger is.
- [ ] It looks like a place you could move around in, not only a portrait.
- [ ] It shows at least one thing to *do* that is not in the reference.

Flag, but still save, anything with: lettering or interface; pinball parts; train track; a literal stone castle; butterflies or moths; sailboats; paper craft; glowing wireframe grids. Steven has ruled these out. They are left out of the prompts on purpose, because naming them tends to summon them.

## What to send back

Push to this branch, or to a branch of your own and name it. In `results/NOTES.md`, for each picture, two or three lines:

- **Mechanic it invented**, described so a designer could build it.
- **Worth stealing**: one material, shape, light or colour idea.
- **Problem**, if any.

End with your three favourites and why. **Steven picks the direction.** Please don't narrow the set before he sees all twelve.

---

# Prompts

## a set

### looker-a · Tidal lagoon of glass
Attach `refs/looker-a.jpg` · low, over the player's shoulder

```text
Use the attached game screenshot only for its camera position and layout: a small spinning top in the near foreground, a giant eye creature beyond it, rings of blocks around the creature. Reimagine everything else as a breathtaking frame from a finished 3D action game set in a warm tropical lagoon at golden hour, where everything alive is made of hand-blown glass. The water is ankle deep, blazing turquoise fading to hot coral at the horizon, clear enough to see ribbons of colour in the sand below. The eye is as big as a lighthouse, a wet amber and magenta marble with galaxies of tiny bubbles inside, peering over soft frilled lids like a curious sea creature. Its rings are huge curved segments of candy-striped glass that float and turn on the tide, each with a captured swirl of light trapped inside. One has just been struck and is bursting into chunky glowing pieces that skip across the water. The hero is a jewel-like spinning top of ivory and mint with six bold curved blades, leaning hard into a turn and throwing up a tall curling wake. Wherever the eye looks, the water rises into glass waves that the hero can ride. Invent one more playful way the water, the glass and the creature's gaze affect each other, and show it happening. Sunlight pours through every object and scatters coloured light over everything. Joyful, luscious, intensely saturated, tactile and alive. Clean picture with no writing.
```

### listener-a · The singing whirlpool
Attach `refs/listener-a.jpg` · straight down

```text
Use the attached game screenshot only for its overhead camera and its big spiral layout. Reimagine it as a spectacular frame from a finished 3D adventure game, looking straight down into a vast spiral canyon where sound has become a liquid. Glossy rivers of cobalt, tangerine and hot pink pour inward along terraced ceramic channels, folding over one another in thick marbled bands without mixing, toward a sleeping creature at the centre: a colossal soft ear like a glazed seashell and a rose at once, golden outside and flushed raspberry within. Every loud thing makes perfect circular ripples that harden for a moment into raised ridges, and the tiny hero, a spinning top in ivory and mint with six bright blades, is racing along the crest of one ripple as it freezes ahead of it. Around the spiral grow clusters of enormous bell-shaped flowers, some ringing and sending ripples to collide with others. One ceramic wall has shattered and its pieces are being carried round and round by the current. Invent a few curious little creatures who live here and are doing something clever with the echoes. Seen from high above in crisp late-morning light with long playful shadows, richly glazed surfaces, deep saturated colour and one calm area of deep blue to rest the eye. Dizzying, delicious and full of motion. Clean picture with no writing.
```

### gulper-a · Citrus geyser country
Attach `refs/gulper-a.jpg` · ground level

```text
Use the attached game screenshot only for its ground-level camera, with a small spinning top close to us and a huge round mouth creature beyond it. Reimagine it as a mouth-watering frame from a finished 3D action game, in a land made of giant fruit. The ground is glistening citrus flesh, lime and blood orange, with translucent juice sacs that bulge like cushions and burst underfoot, and steaming pools of bright passionfruit nectar. The mouth creature is a mountain-sized happy glutton, plush and pitted like orange peel, tangerine and hot pink, with a ring of smooth sugar-crystal teeth. It is in the middle of an enormous inward breath, and everything is being pulled toward it in long curving streams: juice, seeds, bubbles, chunks of broken tooth, and small round creatures holding on to stalks for dear life. The hero, an ivory and mint spinning top with six curved blades, skids sideways against the wind right in front of the camera, spraying juice, about to be flung by a stretched, bending stem. Geysers behind it launch platforms of foam into a peach and aqua sky. Invent something funny that happens when the creature swallows the wrong thing. Bright noon light glowing through the wet flesh of the fruit, huge scale, intense juicy saturated colour, a feeling of laughing while running for your life. Clean picture with no writing.
```

### throb-a · The furnace heart
Attach `refs/throb-a.jpg` · from behind the creature, looking back at the player

```text
Use the attached game screenshot only for its layout: a great heart creature in the foreground with thick tubes reaching out to domed chambers, seen from behind, and the tiny hero facing us from across the arena. Reimagine it as an awe-inspiring frame from a finished 3D action game, inside a colossal workshop of molten colour. The heart is a living furnace of ruby enamel and polished rose gold, seams glowing, and with each beat it pumps blinding liquid light through ribbed transparent tubes: scarlet, violet, electric turquoise, molten gold. Each colour fills its own round chamber and changes what that chamber does. One spouts a fountain of liquid fire, one blows glowing glass bubbles that drift as stepping stones, one is overfilled and cracking open, spilling a bright river across a floor of deep peacock-blue tiles that spring up and down with the pulse like piano hammers. Far across the arena the hero, a spinning top in ivory and mint with six blades glowing hot at the tips, charges straight toward us, carving a trail of golden sparks and leaping between rising tiles. Invent a clever way the player could redirect the flow of colour, and show it under way. Glowing light from within against rich cool shadow, gleaming worn metal with fine scratches, enormous heat and energy, saturated and magnificent, never gloomy. Clean picture with no writing.
```

### clutch-a · The festival loom
Attach `refs/clutch-a.jpg` · three-quarter view from the side

```text
Use the attached game screenshot only for its three-quarter camera and for its giant five-fingered hand creature reaching across the arena toward a small spinning top. Reimagine it as a dazzling frame from a finished 3D action game in a land woven from cloth. Hills are quilted silk in magenta, saffron and ultramarine, valleys are stretched taut like trampolines, and thousands of bright cords run overhead between tall carved posts. The hand is an exuberant festival puppet the size of a building, each finger wrapped in different embroidered bands, tassels and mirrored beads, and it plays the cords of the landscape like a harp. Where it plucks, whole hillsides bounce. The hero, an ivory and mint spinning top with six curved blades, has hooked one long golden cord and pulled it into a deep V, a heartbeat before being slung across the sky. Behind it a finger is coming unravelled in glorious loops of colour, scattering beads that bounce everywhere in arcs. Little patchwork creatures ride the bouncing cloth. Invent a surprising way that unpicking one thread changes the shape of the land, and show it. Low warm afternoon sun raking across stitches and sheen, sumptuous fabric detail, exuberant pattern balanced by large plain areas of single colour, extremely vivid. Clean picture with no writing.
```

### still-a · The day colour came back
Attach `refs/still-a.jpg` · wide and low

```text
Use the attached game screenshot only for its wide low camera and its pale ringed creature in an empty white land with a small spinning top nearby. Reimagine it as the unforgettable final scene of a finished 3D adventure game. The world is a silent white porcelain plain, smooth as an eggshell, under a pearly sky. In its middle rests a vast gentle creature of white porcelain with one sleepy eye, a listening ear, a small mouth, a slow heart and a great hand curled protectively around itself, all nested inside enormous broken rings. The hero, an ivory and mint spinning top with six blades, is racing across the plain, and everything it touches bursts into colour. Behind it unrolls a wide roaring trail of living paint: vermilion meadows springing up, emerald pools, violet hills inflating like bread, golden rain falling upward, strange delighted creatures cracking out of the porcelain and shaking themselves awake. The colour is just reaching the first ring, which is splitting open like a flower, and the creature's eye is widening in wonder instead of fear. Invent the way each colour wakes a different kind of movement in the land, and show several at once. The left of the picture is pure hush, the right is a riot. Luminous, epic in scale, tender and jubilant, with the most saturated colour imaginable against clean white. Clean picture with no writing.
```

## b set

### looker-b · The garden that watches
Attach `refs/looker-b.jpg` · high, tilted

```text
Use the attached game screenshot only for its high tilted camera and its arrangement of a central eye with two broken rings of blocks around it. Reimagine it as an enchanting frame from a finished 3D action game set in an impossible flower garden on a bright spring morning. The eye is the heart of a single gigantic bloom, its iris a kaleidoscope of violet, gold and peacock green, and the rings are its thick lacquered petals, scarlet and tangerine on top and electric blue beneath, slowly opening and shutting to protect it. All across the emerald and fuchsia meadow, hundreds of smaller buds turn to follow the hero, and wherever their combined gaze falls, crystals and springy vines shoot out of the ground. The hero, an ivory and mint spinning top with six curved blades, mows a perfect looping path through waist-high blossoms, flinging up a huge spiral of petals and pollen that dazzles part of the garden shut. One great petal has snapped off and is being ridden like a sledge by tiny seed creatures. Invent a cheeky way to trick the garden into looking the wrong way, and show it working. Fresh sunlight, dew, thick waxy surfaces with real weight, bold graphic shapes seen from above, ravishing complementary colour with calm stretches of plain green. Playful, a little strange, utterly gorgeous. Clean picture with no writing.
```

### listener-b · Night market of echoes
Attach `refs/listener-b.jpg` · low, close to the walls

```text
Use the attached game screenshot only for its low camera, with a small spinning top near us and a shell-shaped creature behind curved walls. Reimagine it as a magical night-time frame from a finished 3D action game in a warm, humid jungle that glows. The creature is a towering shell-shaped listener made of layered mother-of-pearl and velvety coral, lit from inside like a lantern, resting in a natural amphitheatre. Its spiral walls are living organ pipes, fat striped mushrooms and hollow reeds in ultraviolet, teal, hot orange and lemon, each glowing brighter when it hears something. Sound is visible here: soft rings of coloured light roll out from every impact and make plants bloom, bridges uncurl and fireflies gather into shapes. The hero, an ivory and mint spinning top with six blades edged in light, coasts silently over a mirror-still black pool, leaving a single thin bright line, while far off on the right a thrown crystal has just burst against a drum-like mushroom, and every wall in the place is swinging toward the noise. Small big-eared creatures tiptoe with their hands over their mouths. Invent another instrument in this forest that a clever player could use as a weapon. Deep indigo darkness with blazing saturated colour reflected in water, mist, tension and delight together. Clean picture with no writing.
```

### gulper-b · Cloud whale atoll
Attach `refs/gulper-b.jpg` · high three-quarter

```text
Use the attached game screenshot only for its high three-quarter camera and for its round mouth creature inside a broken horseshoe of teeth, with a small spinning top at the left. Reimagine it as an exhilarating frame from a finished 3D action game set among floating islands high in a brilliant blue sky. The creature is an immense friendly cloud-eater, a round velvety whale in flamingo pink and butter yellow, lying on its back in the middle of a ring of drifting islets with its great mouth open to the sky. The islets are its teeth, polished opal boulders each carrying a tiny jungle, all tethered by springy vines. It inhales whole clouds that twist down in fat pastel spirals, then sneezes them out as rainbow hail. The hero, an ivory and mint spinning top with six curved blades, rides the edge of a spinning cloud funnel, banking steeply like a racer on a curved wall, knocking loose pieces of opal that tumble through the air in a glittering arc. Waterfalls pour off the islets and are drawn sideways and up by the breath. Puffball creatures use leaves as parachutes. Invent a way the player might ride the creature's breath in and back out, and show the route in the shape of the clouds. Radiant high-altitude light, vertiginous depth, billowing softness against gleaming stone, vivid cyan, pink and gold. Clean picture with no writing.
```

### throb-b · The reef that beats
Attach `refs/throb-b.jpg` · low, wide

```text
Use the attached game screenshot only for its low wide camera, with a small spinning top on the left and a red heart creature joined by tubes to round chambers. Reimagine it as a ravishing frame from a finished 3D action game on the floor of a sunlit tropical sea. The heart is a colossal crimson anemone with a velvety pleated body and a crown of golden fronds, and it pumps visible currents of coloured water through branching coral pipes to swollen pearl chambers in lilac, tangerine and aquamarine. With every beat a great soft ring of pressure rolls outward through the water, bending the kelp, tumbling the sand and shoving everything in its path. The hero, an ivory and mint spinning top with six blades, wrapped in a tight silver spiral of bubbles, surfs the front of that ring between two leaning coral towers, one of which is crumbling into big chalky pieces. Shoals of ribbon-shaped fish split around it, and one pearl chamber has been knocked loose and is rolling downhill, gathering speed. Invent a strange and lovable sea creature that the player could team up with, and show how. Dancing sunbeams, drifting specks, depth fading to rich ultramarine, hot coral reds against brilliant aqua, sensuous rounded shapes and enormous energy. Clean picture with no writing.
```

### clutch-b · Copper storm
Attach `refs/clutch-b.jpg` · low, player large in front

```text
Use the attached game screenshot only for its low dramatic camera, with the spinning top large in the foreground and a giant hand creature looming behind it. Reimagine it as a heart-pounding frame from a finished 3D action game in a canyon of burnished metal during a wild, colourful thunderstorm. The hand rises from the canyon floor like a landmark, five huge jointed fingers of beaten copper, violet enamel and worn brass, scratched and polished by centuries of grabbing, with a great glowing storm held in its palm like a pet it is afraid to lose. Fat ropes of magenta and lemon lightning jump from fingertip to fingertip, and wherever they touch the ground the metal ripples like water and stays wavy. The hero fills the lower right of the picture, an ivory and mint spinning top with six heavy curved blades, one of them knocked loose and whirling away in a shower of white-hot sparks, the rest catching a bolt and wearing it like a crown. One giant finger is slamming down just behind it, throwing up curling sheets of metal. Invent a gleeful way the player could steal the lightning and send it back, and show it in the shapes. Boiling clouds in violet, teal and apricot, gleaming wet reflections everywhere, crisp edge wear and fine scuffs, thrilling scale, electric saturated colour. Clean picture with no writing.
```

### still-b · The orrery of kept things
Attach `refs/still-b.jpg` · high, nested rings

```text
Use the attached game screenshot only for its high camera and its pattern of many nested rings around one pale eye. Reimagine it as a jaw-dropping frame from a finished 3D adventure game, where the rings are the orbits of a living, handmade miniature universe hanging in a warm twilight sky. At the centre curls an ancient shy creature of moonstone and opal with a single luminous eye. Around it turn vast rings, each a curved ribbon of land you could roam on, and each a different tiny world: a ring of rolling pink dunes, a ring of rushing turquoise river, a ring of ember-orange volcano gardens, a ring of deep green jungle, a ring of snow like sugar. Lost and treasured things float between them inside soap-bubble spheres, kept safe and perfectly still. The hero, an ivory and mint spinning top with six curved blades, leaps from the river ring to the volcano ring, dragging a long arc of water that is turning to steam and glitter behind it. One ring has broken, and its pieces are drifting apart while small creatures hop between them, waving. Invent what comes out when one of the bubbles pops, and show it. Rich plum, gold and turquoise dusk, iridescent surfaces, dozens of delightful tiny details to discover but one clear path for the eye toward the creature. Grand, whimsical, glowing with saturated colour. Clean picture with no writing.
```

---

## If you take over from someone else

Look in `results/` first and continue with the first id that has no `.png`. Check your job history before sending anything twice.

**Known limits of the references.** They were taken in-game with the camera freed and the pinball parts hidden. Colours are muted because a land is dull until its creature is freed. In `throb-a` the player is small, at the top left of centre. The paired rails around each creature are being removed from the game, so there is no need to keep them.
