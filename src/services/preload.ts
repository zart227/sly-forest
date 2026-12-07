import { Asset } from 'expo-asset';

import { preloadedImages } from '@/assets';

export async function prefetchAssets(): Promise<void> {
  await Asset.loadAsync([...preloadedImages]);
}
