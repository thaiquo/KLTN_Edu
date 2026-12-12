import type { AiClassRequirement, AiClarification } from '../api/aiClasses';

type ClarificationValue = { name?: string; value?: string; code?: string };

export function patchAiClassRequirement(requirement: AiClassRequirement, clarification: AiClarification, option: ClarificationValue) {
  const label = option.name || option.code || option.value || '';
  if (clarification.field === 'SUBJECT') return { ...requirement, subjectHint: label };
  if (clarification.field === 'LEVEL') return { ...requirement, levelHint: label };
  if (clarification.field === 'TEACHING_MODE') {
    const teachingMode = (option.value || option.code || label) as AiClassRequirement['teachingMode'];
    return { ...requirement, teachingMode, locationHint: teachingMode === 'ONLINE' ? null : requirement.locationHint };
  }
  if (clarification.field === 'LOCATION') return { ...requirement, locationHint: label };
  return requirement;
}

export function mergeAiClassOptional(requirement: AiClassRequirement, optional: { learningGoal?: string; weakTopics?: string; classPreferences?: string }) {
  return {
    ...requirement,
    learningGoal: requirement.learningGoal?.trim() || optional.learningGoal?.trim() || null,
    weakTopics: requirement.weakTopics?.length ? requirement.weakTopics : splitList(optional.weakTopics),
    classPreferences: requirement.classPreferences?.length ? requirement.classPreferences : splitList(optional.classPreferences),
  };
}

function splitList(value?: string) {
  return value?.split(/[,;\n]/).map(item => item.trim()).filter(Boolean).slice(0, 12) || [];
}
