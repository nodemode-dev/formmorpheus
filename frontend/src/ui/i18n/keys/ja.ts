// Stretching picked keys, retime_keys's answers and What's New for 0.80.0.
export const table: Record<string, string> = {
  "Stretch Keys": "キーを伸縮",
  "{name} has no two keys on different frames there to retime.": "{name} にはそこに、タイミングを変えられる別々のフレームのキーが 2 つありません。",
  "Give percent above 0, or length of 2 frames or more.": "0 より大きい percent か、2 フレーム以上の length を指定してください。",
  "That would put two keys on one frame or a key outside {name}. Use a smaller change.": "2 つのキーが同じフレームに重なるか、キーが {name} の外に出ます。変更を小さくしてください。",
  "Squash, stretch, skew and key timing": "つぶし・伸ばし・傾斜とキーのタイミング",
  "Squash and stretch anything": "なんでもつぶして伸ばす",
  "Drag a corner to scale each way on its own; hold Shift to keep the proportions. A side node stretches one way, groups and drawings too, and Shift scales the whole from that side.": "角をドラッグすると縦横を別々に拡大縮小します。Shift を押したままなら縦横比を保ちます。辺のノードはグループや描画も含め一方向に伸ばし、Shift でその辺から全体を拡大縮小します。",
  "Hold Ctrl (Cmd on a Mac) and drag a side node to slant what is picked. Skew X and Skew Y are in Properties and key like the other Move channels.": "Ctrl(Mac では Cmd)を押したまま辺のノードをドラッグすると、選択中のものを傾けます。傾斜 X と傾斜 Y はプロパティにあり、ほかの移動チャンネルと同じくキーを打てます。",
  "Pick a run of keys": "キーを範囲で選ぶ",
  "In Channels and the Sequencer, Shift-click picks every key from the last one you clicked to this one, across the rows between. Ctrl-click (Cmd on a Mac) adds or drops one key.": "チャンネルとシーケンサーで Shift クリックすると、最後にクリックしたキーからこのキーまで、間の行にまたがるすべてのキーを選びます。Ctrl クリック(Mac では Cmd)は 1 つ追加または解除します。",
  "Stretch keys in time": "キーを時間方向に伸ばす",
  "Alt-drag the first or last picked key to spread or squeeze the pick about the other end. Keys stay on whole frames, never meet, and one Undo puts them back.": "選んだ最初か最後のキーを Alt を押しながらドラッグすると、反対の端を基準に選択を伸ばしたり縮めたりします。キーは整数フレームに留まり、重なることはなく、取り消し 1 回で元に戻ります。",
  "Boxes that fit": "ぴったりの枠",
  "A vector drawing's box hugs what it draws, so what lies behind it can be clicked, and a part picked inside an animated group keeps its box on the part.": "ベクター描画の枠は描かれた部分に沿うので、その後ろのものをクリックできます。アニメーションするグループ内で選んだ部品は、枠がその部品に付いたままです。",
  "Agents can retime and transform": "エージェントがタイミング変更と変形を行えます",
  "With your approval, outside agents can move, scale, skew or turn one content and stretch its keys in time.": "承認すれば、外部エージェントが 1 つのコンテンツを移動、拡大縮小、傾斜、回転し、そのキーを時間方向に伸ばせます。",
};
