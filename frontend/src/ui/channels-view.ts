// What the Channels grid lends the rest of the app while it is the Timeline on show: the frames in view, which playback
// loops in as it does in the Sequencer's, and the zoom commands. Both answer null or false while Channels is hidden,
// so the Sequencer takes them.
export type ZoomAct = 'in' | 'out' | 'fit';

export const channelsView: {
  range: () => { from: number; to: number } | null;
  zoom: (act: ZoomAct) => boolean;
} = { range: () => null, zoom: () => false };
