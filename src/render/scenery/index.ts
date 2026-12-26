import { Track } from '../../sim/track';
import { EnvironmentId, Theme } from '../theme';
import { atlantis } from './atlantis';
import { candy } from './candy';
import { city } from './city';
import { desert } from './desert';
import { frost } from './frost';
import { funfair } from './funfair';
import { haunted } from './haunted';
import { house } from './house';
import { jungle } from './jungle';
import { Stage } from './kit';
import { moon } from './moon';
import { suburb } from './suburb';
import { volcano } from './volcano';

const BUILDERS: Record<EnvironmentId, (stage: Stage) => void> = { candy, jungle, desert, city, atlantis, frost, volcano, suburb, house, haunted, moon, funfair };

/** Everything around the road: the ground, the supports and the props. It is only for show. */
export function scenery(track: Track, theme: Theme): Stage {
  const stage = new Stage(track, theme);
  BUILDERS[theme.env](stage);
  return stage;
}
