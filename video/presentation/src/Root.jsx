import { Composition } from 'remotion';
import { Video, setFrames, setScenes, sceneFrames, FPS } from './Video.jsx';

const clips = (set, prefix) => setScenes(set).map((s, i) => (
  <Composition key={s.id} id={`${prefix}-${String(i + 1).padStart(2, '0')}-${s.id}`} component={Video}
    defaultProps={{ only: s.id }} durationInFrames={sceneFrames(s.id)} fps={FPS} width={1920} height={1080} />
));

export const Root = () => (
  <>
    {/* The 180-second pitch (Idea to Unicorn standard) and the long presentation. */}
    <Composition id="Pitch180" component={Video} defaultProps={{ set: 'pitch' }} durationInFrames={setFrames('pitch')} fps={FPS} width={1920} height={1080} />
    <Composition id="Agros" component={Video} defaultProps={{ set: 'long' }} durationInFrames={setFrames('long')} fps={FPS} width={1920} height={1080} />
    {/* One composition per scene, for exporting separate clips to DaVinci Resolve / Premiere / CapCut. */}
    {clips('pitch', 'pitch')}
    {clips('long', 'scene')}
  </>
);
