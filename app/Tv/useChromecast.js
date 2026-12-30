import { NO_CAST } from './castChannel';
import useCastPreview from './useCastPreview';

/** Google Cast is only built into the Android app; see useChromecast.android.js. */
export default __DEV__ ? useCastPreview : () => NO_CAST;
