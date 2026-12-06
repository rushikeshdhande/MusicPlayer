// index.js
import { registerRootComponent } from 'expo';
import TrackPlayer from '@rntp/player';
import App from './App';
import { applyNotificationCommands } from './src/core/services/audio/notificationControls';
import { registerNotificationActions } from './src/core/services/audio/notificationActions';

TrackPlayer.registerPlaybackSession(async () => {
  // Must be registered before the first await.
  registerNotificationActions();

  try {
    await TrackPlayer.setupPlayer({
      contentType: 'music',
      handleAudioBecomingNoisy: true,
      autoHandleInterruptions: true,
      android: {
        taskRemovedBehavior: 'continue',
      },
    });
  } catch (err) {
    // console.log('[RNTP] setupPlayer skipped:', err?.message);
  }

  // Ã¢Å“â€¦ same function as everywhere else -> Prev/Play/Next/Shuffle + Star
  await applyNotificationCommands();
  // console.log('[RNTP] Commands registered');
});

registerRootComponent(App);
