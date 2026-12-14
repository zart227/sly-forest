import { router, type Href } from 'expo-router';

import { backAction } from '@/navigation/backAction';

export function goBack(fallback: Href): void {
  if (backAction(router.canGoBack()) === 'back') {
    router.back();
    return;
  }
  router.replace(fallback);
}
