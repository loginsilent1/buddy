export const PLUS_FEATURE_URL = 'pocketbuddy://e2e/plus-feature';

export function isPlusFeatureUrl(url: string | null | undefined): boolean {
  return typeof url === 'string' && url.split('?')[0] === PLUS_FEATURE_URL;
}
