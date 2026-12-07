import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ClassDetailScreen } from '../../src/components/classes/ClassDetailScreen';

export default function PublicClassDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const classId = Number(id);
  return <ClassDetailScreen classId={Number.isFinite(classId) ? classId : undefined} />;
}
