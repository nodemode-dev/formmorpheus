---
name: key-editing
description: "How FormMorpheus picks, moves and stretches keyframes in Channels and the Sequencer: plain, Shift-range, Ctrl or Cmd toggle and lasso picks, moving picked keys, Alt-dragging the first or last picked key to stretch the pick in time, and the retime_keys MCP tool that does the same for an agent. Use when a key pick, a key drag or a stretch misbehaves, when an agent needs to slow down or speed up an animation, or when changing ui/frames-grid.ts, ui/timeline.ts, ui/key-stretch.ts, ui/key-group.ts, engine/key-select-ops.ts or app/agent-retime.ts."
---

# Key editing

A key is named by its block, its lane and its frame counted from the block's own start (`KeyRef` in `engine/key-select-ops.ts`; the Sequencer's `KeySelection` holds the same per block without the id). Movie time for a key is `keyZero(movie, block) + frame`, which walks the groups around a part (`localFrame` in `engine/span.ts`), so a pick may span blocks and groups.

## Picking

| Gesture | Channels (`ui/frames-grid.ts`) | Sequencer key lanes (`ui/timeline.ts`) |
| --- | --- | --- |
| Click a key | picks it, or keeps the pick it belongs to so a drag moves them all | edits that one key (drag moves it) |
| Ctrl-click (Cmd on a Mac) | adds or drops one key | adds or drops one key |
| Shift-click | every key from the last key clicked without Shift to this one, across the rows between (`keySpot`, `keysIn`) | the same across lanes and tracks (`keyAnchor`, `keysUnder` with a box) |
| Drag from an empty spot | lasso: replaces; Shift adds; Ctrl or Cmd flips each key it takes | lasso: flips each key it crosses |
| Click a channel's name | every key of that channel (Shift adds) | |

On a Mac, Ctrl-click is the context menu, so Channels toggles with Cmd there (`isMac`).

## Stretching

Alt-drag the first or last picked key (in movie time) when the pick spans two frames or more: the other end stays and every picked key lands on the whole frame nearest `anchor + (frame - anchor) x ratio`, keeping its values, ease and handles. `stretchKeys` refuses a result where two keys of one lane would meet, a key would leave its block, or land on a key that is not picked; `KeyStretch` (`ui/key-stretch.ts`) then settles on the nearest frame back toward where the end was, so the drag stops just before. It always computes from the movie and pick the drag started with, so rounding never piles up, and runs under one tag, so the drag is one Undo step. The readout by the pointer shows the span (both ends counted) and the percent; Channels also draws a bracket over the frames. Alt on a key in the middle of the pick, or on an unpicked key, is an ordinary press.

## Properties and effects

Properties (`ui/frames-dock.ts`) follows the picked key: `DockHooks.pickedKey` gives the grid's pick in Channels and the key editor's pick in the Sequencer. An effect lane shows its fields (`patchLane`, `writeLane`) in place of the block's; every field has a key button (`toggleFieldKey`, `toggleKey`) that adds or removes a key at the Playhead, and every number label scrubs (`scrubDown`), as one gesture closed by `engine.endGesture`. `DockHooks.readOnly` is true in Schematic, where the section is inert. Add Effect (`app/features/effect-add.ts`) registers one `fx-add-[id]` command per effect and shows them in the Sequencer block menu, the Channels layer menu and the channel menu.

## For agents

`get_movie` lists each content's key frames per lane, counted from its own start. `retime_keys {content, lane?, from?, to?, percent | length, keep?}` asks first; the window (`app/agent-retime.ts`) takes the content's keys (one lane, or every lane but `time`; only those from `from` to `to`), stretches them to `percent` of their span or to `length` frames (both ends counted) about the first key (`keep` start) or the last (end), saves, and answers with the span before and after. A change that would merge keys or leave the block is refused with that reason; ask for a smaller change or lengthen the block first.

## Checking a change

- Channels: key a block at three frames; click, Ctrl-click and Shift-click across two rows; Alt-drag the last picked key out and back. The keys keep their order, never merge, stop at the block's end, and one Undo puts them back.
- Sequencer: open a lane's channels (its chevron), then do the same on a channel row. The Playhead's pill sits over the collapsed lane row at the Playhead.
- Agent: `get_movie`, then `retime_keys` with `percent` 150, then `get_movie` again; a `length` past the block is refused.
