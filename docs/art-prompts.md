# Art prompts for Higgsfield

Prompts for the 42 art files listed in `.kiro/steering/art-and-motion.md` ("Art files"). Written for Higgsfield (Basic plan). Higgsfield's models, settings and limits change, so check them in the app before you start.

Only the coloured file is made. The code derives the grey version at load time (steering, "Uncoloured versions"). There are no `-grey` files.

## How to work

1. **Model.** Use one model and the same settings for every file, so the set looks like one hand made it. Pick a model that writes a real transparent background (alpha channel) into the PNG. On 2026-11-28 Higgsfield listed two: **GPT Image 2.6** (transparency built in) and **Seedream 5.5** (Background setting: Transparent). Make the style anchor in both, keep the one you like better, and use only that one from then on. Write the model and settings down for the licence log.
2. **Style anchor.** Make `forest-sky` first (the owner starts with the backdrops), with the soft flat mockups attached as image references. Keep generating until one is right. From then on, attach that image as the image reference for every other file, and paste the style block into every prompt.
3. **Transparency (no manual work).** Every file below says **Background: transparent** or **Background: opaque**.
   - *Transparent*: set the model's background option to Transparent, and paste the prompt as it is. Each transparent prompt already ends with the transparency sentence and describes no backdrop, sky, room or colour behind the object; a described backdrop can override the setting. Use the transparent negative prompt.
   - *Opaque*: set the background option to Opaque (or Auto). These are full scenes.
   - *Check*: open the PNG and confirm the empty area is really empty (it shows as a checkerboard in a viewer that supports transparency, and the checkerboard is not part of the picture). A painted grey-and-white checkerboard means the model drew one: generate again. Only if a good image keeps coming back with a background, use Higgsfield's Image Background Remover on it as a last resort.
4. **Size.** Generate at the widest ratio the model offers for the strips (3840 wide), use Higgsfield's upscaler if needed, then crop or extend to the target size. Sizes may be rescaled in the app, so a close match is fine. Do not leave a visible seam, and make sure an upscale or extend keeps the transparency.
5. **Watermark.** Before you make the set, check that a Basic-plan image comes out with no watermark. A watermark on a game asset would show in the game.
6. **Check.** Palette and silhouette matter more than detail. Reject any image with painted glow, text, a frame or a painted background on a transparent file.
7. **First gate.** After the first coloured forest file exists, check how the code-derived grey version looks. The shapes must stay readable in grey. If they do not, tell me and we change the mapping before you make the rest.
8. **Delivery.** Put the PNG files, with the exact file names below, in `art/incoming/` at the repo root.

## Influences

- **The owner's mockups** (2026-11-28): soft, flat storybook night forest, a violet night haze in the distance, dark leafy frames at the top corners and bottom edge, mossy rocks, ferns and small violet flowers along the sides, a winding stone path to a lit point in the distance. They are visual reference only: never shipped, traced or committed. The painterly realistic garden-gate mockup is not the direction; the soft flat ones are.
- **Yayoi Kusama.** The art is inspired by her dot work: repeating round dots of varied size, nets of tiny dots that follow the form of a surface, and pattern as a way of filling the world. This is an influence on our own original images, not a copy: no reproduction of any of her works or signature objects (for example the yellow pumpkin with black dots), and her name is not used in the prompts. The prompts describe the dot motif instead.
- **How the dots are used:** on surfaces (moss, mushroom caps, bark, stones, leaves, fog, the sky as fields of tiny stars), in the palette colours, always following the shape they sit on. Never a flat pattern over the whole image, and never across the clear middle band where targets appear. In grey, the dots must stay a texture and not hide the silhouettes.

## Style block

Paste this at the start of every prompt:

> Original storybook illustration, a game art asset for a calm haunted night garden. Soft rounded silhouettes, gentle painterly shading, flat colour areas with subtle gradients, a soft violet night haze. Surfaces are decorated with repeating round dots of varied size and nets of tiny pale dots that follow the form of each surface (dotted moss, bark, stones and leaves); the dots never cover the whole picture. Calm, friendly and beautiful, never scary. Palette only: deep midnight blue (#0B1030, #142257, #1F4B8A), moon blue (#2A86C8), foliage green (#3F7A55, shadow #1D3A32, lit #7FB069), warm lantern amber (#F0A840, pale #FFE2A0), spirit blue (#4FC3F0), spirit gold (#F7D774), violet (#B48CF2), pink (#EE98C4), bone white (#F3EBDD). No text or letters, no painted glow, halo or light rays, no lens flare. No character, creature or building from any existing game, film, book or illustration.

## Negative prompts

Paste one in the negative prompt field if the model has one; otherwise skip it (the prompts already say the same).

- **Transparent files:**
  > background, backdrop, scenery, sky, floor, ground shadow, checkerboard pattern, text, letters, watermark, logo, signature, glow, halo, light rays, lens flare, photorealistic, 3D render, frame, border, vignette, scary, gore, ghost face, existing characters
- **Opaque files:**
  > text, letters, watermark, logo, signature, glow, halo, light rays, lens flare, photorealistic, 3D render, frame, border, vignette, scary, gore, ghost face, existing characters

## Sprite rules

For files 1 to 6 and 39 to 40: one object only, centred, front view, at least 15% empty margin on every side, no ground, no shadow on the ground.

## Order

Level 1, Lantern Garden, first: its backdrops (7 to 23), then its targets (1 to 4) and journey pieces (24 to 30). Then the hall (5, 6, 31 to 40), then Bloom (41 to 42). If time is short, the minimum set is 1-4, 7-10, 12, 15, 17-20 and 28-30.

## Targets (512x512, Background: transparent)

1. `lantern-unlit.png`: A small unlit garden lantern: pointed roof, four dark glass panes, a short wooden post. The panes are dark and dull, no light inside. Isolated object on a fully transparent background, nothing behind it.
2. `lantern-lit.png`: The same lantern as `lantern-unlit`, now lit: the four panes are warm amber (#F0A840) with a pale inner colour (#FFE2A0). Same shape and size. Do not paint a glow outside the lantern. Isolated object on a fully transparent background, nothing behind it.
3. `spirit-blue.png`: A friendly spirit: a soft round body of light in spirit blue (#4FC3F0), two small dot eyes, and a clear water-drop symbol on the body. Original design. No arms, no legs, no mouth. Isolated on a fully transparent background, nothing behind it.
4. `spirit-gold.png`: The same spirit shape as `spirit-blue`, in spirit gold (#F7D774), with a clear leaf symbol on the body instead of the drop. Same size and eyes. Isolated on a fully transparent background, nothing behind it.
5. `echo-orb.png`: An empty glass orb on no stand, clear glass with a faint cool rim light, a soft highlight on one side, empty inside. Isolated object on a fully transparent background; the glass is partly see-through.
6. `echo-swirl.png`: A violet (#B48CF2) swirl of soft mist, designed to sit inside a glass orb, centred, with no outline and no orb. Isolated on a fully transparent background; the mist fades to fully transparent at its edges.

## Forest, shared (Level 1)

7. `forest-sky.png` (3840x1440, Background: opaque): A calm night sky over a forest, seen straight on. A large soft full moon in pale moon blue and bone white, upper right of centre. Gentle clouds in the three midnight blues, with a soft violet (#B48CF2) haze toward the bottom. The sky is filled with fields of tiny pale star dots of varied size, denser in some areas, like a net of dots. Smooth gradient from deep midnight at the top to a lighter violet-blue near the bottom. No trees, no hills, no ground.
8. `forest-hills.png` (3840x700, Background: transparent): A long strip of distant soft rolling hills in dusky violet-blue and dark blue-green, softened by night haze, with a few small round treetops on the crests. Faint nets of tiny pale dots on the hillsides. The bottom edge is solid and extends to the edge of the image. Everything above the hilltops is fully transparent, no sky.
9. `forest-fartrees-a.png` (3840x900, Background: transparent): A long strip of a deep distant forest: many round-topped trees and thick trunks in dark blue-green, softened by a faint violet (#B48CF2) mist between them, lighter toward the centre, where the trees open a little. Small round dots of pale light scattered in the canopy. They stand on a solid base that runs to the bottom edge. Everything above the treetops is fully transparent, no sky.
10. `fog-1.png` (1600x500, Background: transparent): A soft, wide patch of night fog in pale violet-blue tones, very soft edges, with a few tiny pale dots drifting in it. Isolated on a fully transparent background; the fog fades to fully transparent at its edges.
11. `fog-2.png` (1600x500, Background: transparent): A second fog patch with a different shape from `fog-1`, same style. Isolated on a fully transparent background; the fog fades to fully transparent at its edges.
12. `foliage-1.png` (1200x800, Background: transparent): Dark leafy branches with large rounded leaves hanging down from the top edge, touching and running past it, the way branches frame the top corner of a forest scene. Dark green and deep blue-green, a few leaves lit pale green, some leaves patterned with small round dots. Everything around the branches is fully transparent, no sky.
13. `foliage-2.png` (1200x800, Background: transparent): A different branch arrangement, same style as `foliage-1`. Everything around the branches is fully transparent, no sky.
14. `foliage-3.png` (1200x800, Background: transparent): A third branch arrangement, same style. Everything around the branches is fully transparent, no sky.
15. `grass-1.png` (800x300, Background: transparent): A dark foreground clump of broad leaves, ferns and tall grass with soft rounded blades, nearly silhouetted, with a few lit tips and two small violet bell flowers. The bottom touches the edge and runs past it. Everything around the plants is fully transparent.
16. `grass-2.png` (800x300, Background: transparent): A second foreground clump, different from `grass-1`, with small violet five-petal flowers instead of bells. Everything around the plants is fully transparent.

## Lantern Glade (Level 1)

17. `glade1-ground.png` (3840x900, Background: transparent): A forest glade floor seen straight on, with a winding stone path of soft rounded flagstones that starts wide at the bottom centre and narrows toward a point a little above the centre of the image. Along the left and right edges: mossy rocks covered in dotted moss, ferns, broad leaves, small violet and pale amber flowers. The middle band beside the path is open grass with a few flat stepping stones. The ground is lighter toward the centre and darker at the edges. The bottom edge runs to the edge of the image. Everything above the far edge of the ground is fully transparent, no sky and no trees.
18. `glade1-trunk-left.png` (900x2160, Background: transparent): One big old twisted tree trunk with round bark knots and a few roots, standing at the left edge and running past the top and bottom edges, dark brown-violet bark covered in a net of tiny pale dots that follows the bark, patches of dotted moss. The right side is free, with no branches reaching into the middle. Everything around the trunk is fully transparent.
19. `glade1-trunk-right.png` (900x2160, Background: transparent): A different big old twisted trunk, for the right edge, same bark and dot style. The left side is free. Not a mirror image of the left trunk. Everything around the trunk is fully transparent.

## Whisper Glade (Level 1)

20. `glade2-ground.png` (3840x900, Background: transparent): A different forest clearing: a narrow winding dirt path from the bottom centre toward a point above the centre, with scattered flat stepping stones, big mossy boulders with dotted moss on both sides, ferns, violet flowers and small bell flowers. The middle band is clear open grass. The ground is lighter toward the centre. Everything above the far edge of the ground is fully transparent, no sky and no trees.
21. `forest-fartrees-b.png` (3840x900, Background: transparent): A second strip of a deep distant forest, taller and thinner trees than the first strip, same palette and violet mist, with a small mossy stone arch far away at the centre where the path ends. Small round dots of pale light in the canopy. On a solid base that runs to the bottom edge. Everything above the treetops is fully transparent, no sky.
22. `glade2-trunk-left.png` (900x2160, Background: transparent): A twisted trunk for the left edge, a variation on the first glade's left trunk, with a hollow in the bark, same dotted bark. Everything around the trunk is fully transparent.
23. `glade2-trunk-right.png` (900x2160, Background: transparent): A twisted trunk for the right edge, a variation on the first glade's right trunk, with a bracket mushroom with a dotted cap on the bark. Everything around the trunk is fully transparent.

## Journeys A and B (Level 1)

24. `stones-1.png` (600x400, Background: transparent): A small group of mossy stones to stand beside a path. Soft, rounded, dark with lit tops. Isolated on a fully transparent background, no ground around them.
25. `stones-2.png` (600x400, Background: transparent): A second group of stones, different shape. Isolated on a fully transparent background, no ground around them.
26. `mushrooms-1.png` (600x400, Background: transparent): A small group of mushrooms with round caps, pink (#EE98C4) and bone white caps, on short stems. No faces. Isolated on a fully transparent background, no ground around them.
27. `mushrooms-2.png` (600x400, Background: transparent): A second group of mushrooms, different arrangement, one cap violet (#B48CF2). Isolated on a fully transparent background, no ground around them.
28. `hall-exterior.png` (1600x1000, Background: transparent): A moss-roofed old stone hall seen from far away, with warm amber windows and a closed wooden door, standing among a few trees. Original design, not any real or fictional building. Isolated on a fully transparent background: no sky, no moon, no ground beyond the base of the hall and trees.
29. `hall-door-frame.png` (1000x1400, Background: transparent): A tall arched stone door frame, seen straight on, with an empty opening and no door leaf. Moss on the stones. Everything outside the frame and inside the opening is fully transparent.
30. `hall-door-leaf.png` (1000x1400, Background: transparent): A tall arched wooden door leaf, seen straight on, dark wood with iron bands, sized to fit the opening of `hall-door-frame`. Isolated on a fully transparent background.

## Whisper Hall (warm variant: wall shadow #1A120C, wood #3D2B14, lit wood #6B4423, plaster #8A5A38, drapes #4A1830)

31. `hall-wall.png` (3840x1440, Background: opaque): The back wall of an old hall seen straight on: plaster in candlelight, wooden beams, tall windows that show the night forest in blue tones. No furniture, no candles, no door.
32. `hall-columns.png` (600x1800, Background: transparent): A stone column with a simple carved capital, seen straight on, running past the top and bottom edges. Everything beside the column is fully transparent, no wall.
33. `hall-furniture.png` (1200x900, Background: transparent): A few old pieces of furniture standing together: a low table, a chair and a chest. Dark wood. Nothing on top. Isolated on a fully transparent background, no floor and no wall.
34. `hall-arch.png` (3840x1440, Background: transparent): A stone arch in the foreground, framing the image. The arch runs past the left, right and top edges. The whole centre inside the arch is fully transparent, with no room or scene painted behind it.
35. `hall-drape-left.png` (900x2160, Background: transparent): A heavy drape in deep wine (#4A1830) hanging at the left edge, running past the top edge, soft folds. Everything around the drape is fully transparent, no wall.
36. `hall-drape-right.png` (900x2160, Background: transparent): A drape for the right edge. A different arrangement of folds, not a mirror image. Everything around the drape is fully transparent, no wall.
37. `hall-backdoor-frame.png` (1000x1400, Background: transparent): A tall arched wooden door frame for the back of the hall, an empty opening, warm wood. Everything outside the frame and inside the opening is fully transparent.
38. `hall-backdoor-leaf.png` (1000x1400, Background: transparent): The door leaf that fits `hall-backdoor-frame`, warm wood with iron bands. Isolated on a fully transparent background.
39. `candle-unlit.png` (256x512, Background: transparent): A tall cream candle in a small holder, unlit, with a dark wick. Isolated object on a fully transparent background, nothing behind it.
40. `candle-lit.png` (256x512, Background: transparent): The same candle, lit, with a small amber flame (#F0A840 with pale centre #FFE2A0). No painted glow around it. Isolated object on a fully transparent background, nothing behind it.

## Bloom

41. `bloom-backdrop.png` (3840x1440, Background: opaque): The garden behind the hall, at night: a deep midnight sky with a few stars and a calm moon, the back of the old hall far away on one side, trees in both cool and warm tones. No plants in the front, no flowers, no ground.
42. `bloom-ground.png` (3840x900, Background: transparent): Open garden ground with soft grass and moss and a faint stone path, no plants or flowers on it (the code adds them). The bottom edge runs to the edge of the image. Everything above the far edge of the ground is fully transparent, no sky.

## Licence log

For each file, add to `docs/licenses.md`: file name, tool (Higgsfield) and model, plan (Basic, paid), date, the prompt used, and that the image was generated by the owner for this project. Higgsfield's Terms of Use (section 4.4, as its help center summarises it on 2026-11-28) claim no ownership of inputs or outputs and allow commercial use on every plan; read the current terms once more before the images are published in the repository.
