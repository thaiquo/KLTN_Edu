import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ClassDetailScreen } from '../../../src/components/classes/ClassDetailScreen';

export default function SharedClassRoute() {
  const { publicShareId } = useLocalSearchParams<{ publicShareId: string }>();
  return <ClassDetailScreen publicShareId={publicShareId} />;
}
