export function buildTutorMatchingPayload(requirement) {
  const budget = requirement?.budget || {};
  const budgetMin = budget.min ?? null;
  const budgetMax = budget.max ?? null;
  return {
    subjectId: requirement.subject.id,
    levelId: requirement.level.id,
    teachingMode: requirement.teachingMode,
    budgetMin,
    budgetMax,
    provinceCode: requirement.teachingMode === 'OFFLINE' ? requirement.location?.provinceCode || null : null,
    communeCode: requirement.teachingMode === 'OFFLINE' ? requirement.location?.communeCode || null : null,
    preferredSchedules: (requirement.preferredSchedules || [])
      .filter((slot) => slot?.dayOfWeek)
      .map((slot) => ({
        dayOfWeek: Number(slot.dayOfWeek),
        startTime: slot.startTime || null,
        endTime: slot.endTime || null,
        timeOfDayHint: slot.timeOfDayHint || null
      })),
    learningGoal: requirement.learningGoal || null,
    weakTopics: Array.isArray(requirement.weakTopics) ? requirement.weakTopics.filter(Boolean) : [],
    tutorPreferences: Array.isArray(requirement.tutorPreferences) ? requirement.tutorPreferences.filter(Boolean) : [],
    scheduleConstraintMode: requirement.scheduleConstraintMode || 'SOFT',
    budgetConstraintMode: budgetMin === null && budgetMax === null ? 'SOFT' : requirement.budgetConstraintMode || 'SOFT'
  };
}
