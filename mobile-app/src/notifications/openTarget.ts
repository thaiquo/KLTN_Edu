import { Linking } from 'react-native';
import { router, type Href } from 'expo-router';
import { publicWebUrl } from '../config/runtime';
import type { NotificationTarget } from './navigation';

export async function openNotificationTarget(target: NotificationTarget | null) {
  if (!target) return false;
  if (target.href) { router.push(target.href as Href); return true; }
  if (target.webPath && publicWebUrl) { await Linking.openURL(`${publicWebUrl}${target.webPath}`); return true; }
  return false;
}
