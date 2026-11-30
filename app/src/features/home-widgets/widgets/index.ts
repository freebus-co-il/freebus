import { registerHomeWidget } from '../registry';

import { commuteWidget } from './commute';
import { favoritesWidget } from './favorites';
import { nearbyWidget } from './nearby';
import { trainsWidget } from './trains';

/**
 * Every widget the home screen can show, in the order the editor offers them.
 * A new widget is its own folder here, exporting a `HomeWidgetDefinition`,
 * and one line below; the home screen, the Home screen editor and the
 * options page pick it up from the registry.
 */
registerHomeWidget(nearbyWidget);
registerHomeWidget(commuteWidget);
registerHomeWidget(favoritesWidget);
registerHomeWidget(trainsWidget);
