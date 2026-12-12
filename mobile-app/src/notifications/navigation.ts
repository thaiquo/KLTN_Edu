import type { MobileNotification } from '../api/notifications';

export type NotificationTarget = { href?: string; webPath?: string };

function normalized(value?: string | null) { return String(value || '').toUpperCase(); }
function encoded(value?: string | null) { return value ? encodeURIComponent(value) : ''; }

export function notificationTarget(notification: Pick<MobileNotification, 'type' | 'referenceType' | 'referenceId'>, activeRole?: string | null): NotificationTarget | null {
  const type = normalized(notification.type);
  const referenceType = normalized(notification.referenceType);
  const role = normalized(activeRole);
  const ref = notification.referenceId;

  if (type === 'CHAT_MESSAGE' || type === 'CHAT_MESSAGE_RECEIVED' || referenceType === 'CHAT_CONVERSATION') {
    return { href: ref ? `/(app)/messages/${encoded(ref)}` : '/(app)/messages' };
  }
  if (type === 'TUTOR_APPLICATION_REVIEWED' || referenceType === 'TUTOR_APPLICATION') return { href: '/(app)/profile' };
  if (type === 'TEACHING_REGISTRATION_REVIEWED' || type === 'SUBJECT_REQUEST_REVIEWED' || ['TEACHING_REGISTRATION', 'SUBJECT_REQUEST'].includes(referenceType)) return { href: '/(app)/management' };
  if (type === 'COMMUNITY_POST_CONVERTED_TO_CLASS' || type === 'COMMUNITY_POST_COMMENTED' || type === 'COMMUNITY_POST_REPLIED' || referenceType === 'COMMUNITY_POST') return { href: ref ? `/community/${encoded(ref)}` : '/community' };
  if (type === 'CLASS_REVIEWED' || referenceType === 'CLASS') {
    if (role === 'TUTOR') return { href: ref ? `/(app)/tutor-classes/${encoded(ref)}` : '/(app)/teaching' };
    return { href: ref ? `/classes/${encoded(ref)}` : '/classes' };
  }
  if (['ENROLLMENT_ACCEPTED', 'ENROLLMENT_REJECTED', 'ENROLLMENT_SYSTEM_CANCELLED'].includes(type)) return { href: '/(app)/my-classes' };
  if (['ENROLLMENT_REQUESTED', 'ENROLLMENT_CANCELLED'].includes(type) || referenceType === 'ENROLLMENT_REQUEST') return role === 'TUTOR' ? { webPath: '/dashboard?tab=requests' } : { href: '/(app)/my-classes' };
  if (type === 'HOMEWORK_GRADED' || referenceType === 'HOMEWORK') return { href: ref ? `/(app)/homework?sessionId=${encoded(ref)}` : '/(app)/homework' };
  if (type === 'HOMEWORK_SUBMITTED' || referenceType === 'HOMEWORK_SUBMISSION') return role === 'TUTOR' ? { href: '/(app)/teaching' } : { href: '/(app)/homework' };
  if (type.startsWith('DISPUTE_') || referenceType === 'DISPUTE') return role === 'TUTOR' ? { webPath: '/dashboard?tab=complaints' } : { href: '/(app)/disputes' };
  if (type.startsWith('TERMINATION_')) return role === 'TUTOR' ? { webPath: '/dashboard?tab=contracts&subtab=terminations' } : { href: '/(app)/contracts' };
  if (type.startsWith('AGREEMENT_') || type.startsWith('PAYMENT_') || ['AGREEMENT', 'CONTRACT'].includes(referenceType)) return { href: ref ? `/(app)/contracts/${encoded(ref)}` : '/(app)/contracts' };
  return null;
}
