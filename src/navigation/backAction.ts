export function backAction(canGoBack: boolean): 'back' | 'replace' {
  return canGoBack ? 'back' : 'replace';
}
