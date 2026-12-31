import DeviceInfo from 'react-native-device-info';

/**
 * User-Agent for outbound Hugging Face requests (API + model downloads).
 * The `(ai.pocketbuddy)` token is a fixed attribution key on both platforms.
 */
export const hfUserAgent = (): string =>
  `PocketBuddy/${DeviceInfo.getVersion()} (ai.pocketbuddy)`;
