const normalize = (value) => String(value || '').trim().toLowerCase();

export function getSettlementPermissions({
  activeRole,
  userEmail,
  reviewerEmail,
  agreementStatus,
  settlementEligible,
}) {
  const role = normalize(activeRole);
  const actorEmail = normalize(userEmail);
  const assignedReviewerEmail = normalize(reviewerEmail);
  const isAssignedStaff = role === 'staff'
    && actorEmail !== ''
    && actorEmail === assignedReviewerEmail;
  const isActiveAndEligible = normalize(agreementStatus) === 'active'
    && settlementEligible === true;

  return {
    canManage: isActiveAndEligible
      && (role === 'admin' || role === 'tutor' || isAssignedStaff),
    canManuallyPropose: isActiveAndEligible
      && (role === 'admin' || isAssignedStaff),
  };
}
