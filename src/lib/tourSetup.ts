/** A synthetic public-demo identity is not an authenticated account. */
export function canShowTourSetup(hasSession: boolean, publicDemo: boolean) {
  return hasSession && !publicDemo;
}