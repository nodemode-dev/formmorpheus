# Manual: characters, actions and scenes

Characters, the motion you put on them, and the scenery behind them. The long form is "Characters", "Actions", "Starter scenes", "My scenes", "Props", "Scene effects" and "Working with a vector app" in `docs/MANUAL.md`.

## Getting a character

A character is a group whose inner blocks are named parts (a head, a body, arms, legs, a mouth). There are three ways to get one:

1. **The Character Builder.** Content, **Character Builder...**, or New Character... on the Build panel's Characters tab. Presets on the left (Mine, then Women, Men and Specials), a preview in the middle with a **View** row (Front, Three-Quarter, Side, Back) and **Flip**, and the Look, Hair and Outfit choices on the right. Kinds: Human, Robot, Alien, Monster, Fox, Dino and Sprout. **Randomize** and **Reset**, then **Add to Movie**.
2. **A starter character.** 26 starters on the Characters tab (or View, **Characters**). A click, or a drag onto the Stage or the Timeline, adds an independent copy at the Playhead.
3. **An SVG from a vector app.** Draw one group per part and Import (Ctrl+I) the SVG; it arrives already a character. Groups inside groups become child parts. A small mark inside a part sets its pivot.

**Make Character...** turns a group you built by hand into a character. **Save to Characters** keeps one in the Characters library for every movie. **Edit in Character Builder...** reopens a built character and **Apply** keeps its keys, actions and lip-sync.

## Working with a character

- **Pick one part.** Double-click the character on the Stage (not in Perform) to pick the part under the pointer; click another part to switch, press away from every part (or Escape) to go back. Move, turn, scale, the pivot and keys then apply to that part only.
- **Views.** Content, **Character View**: View Front, View Three-Quarter, View Side, View Back and Flip Character, for characters made in the Character Builder.
- **A vector app round trip.** File, Round Trips, **Character as SVG for Vector App...** sends a character out; on the desktop the character remembers the file and **Update from Source...** brings changes back by part name, keeping the animation.

## Actions

An action is a named piece of motion for a character's parts.

- **Apply Action...** (Content, Actions, or right-click the character on the Stage, or the Build panel's Actions tab). 12 starter actions are included. With a loop range set (Alt+I and Alt+O), a looping action repeats as many times as fit.
- An applied action shows as a labelled strip along the block's lower edge; drag its edges to change its length. **Swap Action...** and **Clear Action** change or remove it.
- **Save Action...**, **Delete Action...**, **Export Action...** (a `.fmact` file) and **Import Action...** are in Content, Actions.
- **Walk.** Right-click a spot with the character picked, **Walk To Here**. Content, **Walk** has Walk In from Left and Right and Walk Off Left and Right. A walk that would run past the block's end is refused with a sentence that says so.

## Making a character talk

1. Put a character in the movie; its mouth rests on its Rest drawing.
2. Put a voice on the Timeline: **Record sound...**, Import, or **AI Voice...** (see [[Manual-Sound-Voice-and-Text]]).
3. Choose **Lip-sync from Sound...** on the sound block's menu, check the mouth, and press **Lip-sync**. The mouth shapes are written frame by frame in one undo step.
4. **Use as Mouth Chart...** gives a character a mouth chart from an SVG whose groups are named Rest, MBP, AI, E, O, U, FV and L / th.

## Starter scenes and My scenes

- File, **New from Starter Scene...**: ten scenes (Corner Street, Park, Kitchen, Classroom, Stage, Office, Castle Hall, Space Station, Beach and Living Room), each with its backdrop and props on their own tracks and a floor guide where feet rest. Content, Add, **Add Starter Scene to This Movie...** lays one behind an open movie.
- Movie, **Save as Scene...** keeps scenery you built as a scene of your own: pick the tracks and the background color, then **Save Scene**. My scenes list on the Scenes tab, newest first; a click lays one behind the movie. Each is a `.fmo` in the Scenes folder of the data folder, and the tab needs the engine running.
- **Background Color...** on the Scenes tab sets the Stage's background.

## Props

The Props tab (or Content, **Add Prop...**): 49 objects in three styles (Flat, Outline, Stick) and eight categories (Furniture, Nature, City, Office, Food, History, Future, Signs), with a search box. A click adds the prop at the Playhead on a new track; it stands on the floor guide when there is one.

## Scene effects and layer effects

The Build panel's Effects tab has two large buttons: **Movie FX** and **Layer FX**. **Layer FX** (or Content, **Layer Effects...**) lists every Add Effect effect in its groups (Deform, Color, Blur and Sharpen, Light and Shadow, Stylize, Keying) as cards with a picture; a tap adds one to the picked layer or block at the Playhead in one undo step, and a card the block already has reads Added, with Open and Remove. No right-click is needed. With a group or layer picked inside a group the effect goes on that part and shows on the Stage and in exports (v1.7.0).

Movie, **Scene Effects**, or the Effects tab's Movie FX: Weather (Rain, Snow, Fog, Blowing Leaves), Particles (Dust, Confetti, Fireflies, Bubbles) and Light (Sun Rays, Sunset Glow, Night, Spotlight, Lightning). Each effect in the movie has **Strength**, **From the Playhead**, **To the Playhead** and a remove button. **Remove All Scene Effects** takes them all out. Effects are drawn over the content and under the subtitles, outside the camera.

Related: [[User-Manual]] · [[Manual-Animating]] · [[Manual-Screen-and-Panels]]
