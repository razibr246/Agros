// A route on the flat maps along the real roads, village roads included (supply/tripRoads.js). Until they are read, or where
// the map has none, `path` is drawn as it was given.
import { RouteLine } from './truckMapKit';
import { useRoadTrip } from './LiveTrack';

export default function WayLine({ from, to, path, how = 'line', ...rest }) {
  const way = useRoadTrip(from, to);
  return <RouteLine {...rest} path={way?.onRoad ? way.path : path ?? [from, to]} how={way?.onRoad ? 'road' : how} />;
}
