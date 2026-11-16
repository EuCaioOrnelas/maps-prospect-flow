export interface UpdateEntryOnboarding {
  completed_at: string | null;
  skipped: boolean | null;
  role: string | null;
  tour_completed_at: string | null;
  created_at: string;
}

/** Completion during this login never enables automatic updates in this login. */
export function canShowUpdatesOnEntry(
  onboarding: UpdateEntryOnboarding | null,
  signedInAt: string | null | undefined,
  isTeamMember = false,
): boolean {
  if (!signedInAt) return false;
  // Membros da equipe não passam pelo onboarding.
  if (!onboarding) return isTeamMember;
  const onboardingAt = onboarding.completed_at ??
    (onboarding.skipped && onboarding.role ? onboarding.created_at : null);
  if (!onboardingAt) return false;
  const login = Date.parse(signedInAt);
  if (Date.parse(onboardingAt) >= login) return false;
  // Tour abandonado não bloqueia para sempre; só exige que não tenha terminado neste login.
  return !onboarding.tour_completed_at || Date.parse(onboarding.tour_completed_at) < login;
}