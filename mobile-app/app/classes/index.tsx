import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Search, Sparkles, X } from 'lucide-react-native';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useAuth } from '../../src/auth/AuthProvider';
import { publicClassesApi, type PublicClassFilters } from '../../src/api/publicClasses';
import { AppShell } from '../../src/components/AppShell';
import { ClassCard } from '../../src/components/classes/ClassCard';
import { base } from '../../src/theme/tokens';

const sorts = [{ value: 'newest', label: 'Mới nhất' }, { value: 'soonest', label: 'Sắp khai giảng' }, { value: 'price_asc', label: 'Giá thấp' }, { value: 'rating_desc', label: 'Đánh giá cao' }];

export default function ClassMarketplace() {
  const { user } = useAuth();
  const [keywordInput, setKeywordInput] = useState('');
  const [filters, setFilters] = useState<PublicClassFilters>({ page: 0, size: 9, sort: 'newest' });
  const query = useQuery({ queryKey: ['publicClasses', filters], queryFn: () => publicClassesApi.list(filters), placeholderData: keepPreviousData });
  const page = query.data;
  const activeFilters = useMemo(() => Number(Boolean(filters.keyword)) + Number(Boolean(filters.teachingMode)) + Number(Boolean(filters.availableOnly)), [filters]);
  function applyKeyword() { setFilters(current => ({ ...current, keyword: keywordInput.trim(), page: 0 })); }
  function patch(next: Partial<PublicClassFilters>) { setFilters(current => ({ ...current, ...next, page: 0 })); }
  function openAi() {
    if (!user) return router.push({ pathname: '/(auth)/sign-in', params: { returnTo: '/classes/matching' } });
    if (user.activeRole !== 'STUDENT') return;
    router.push('/classes/matching');
  }
  return <AppShell active="explore" title="Tìm lớp" role={user?.activeRole === 'TUTOR' ? 'TUTOR' : user ? 'STUDENT' : null}>
    <FlatList data={page?.content || []} keyExtractor={item => String(item.id)} renderItem={({ item }) => <ClassCard item={item} />}
      contentContainerStyle={styles.content} refreshing={query.isRefetching} onRefresh={() => void query.refetch()}
      ListHeaderComponent={<>
        <Pressable onPress={() => router.back()}><Text style={styles.back}>← Quay lại Khám phá</Text></Pressable>
        <Text style={styles.eyebrow}>LỚP HỌC ĐÃ ĐƯỢC DUYỆT</Text><Text style={styles.heading}>Tìm lớp phù hợp</Text>
        <Text style={styles.intro}>Dữ liệu được tải trực tiếp từ EduConnect. Bạn có thể xem lớp mà chưa cần đăng nhập.</Text>
        <View style={styles.search}><Search size={18} color={base.muted} /><TextInput value={keywordInput} onChangeText={setKeywordInput} onSubmitEditing={applyKeyword} placeholder="Tên lớp, môn học..." placeholderTextColor="#8999a4" style={styles.input} />{keywordInput ? <Pressable onPress={() => { setKeywordInput(''); patch({ keyword: '' }); }}><X size={17} color={base.muted} /></Pressable> : null}<Pressable onPress={applyKeyword} style={styles.searchButton}><Search size={18} color="#fff" /></Pressable></View>
        <Pressable onPress={openAi} style={styles.ai}><View style={{ flex: 1 }}><Text style={styles.aiTitle}>Tìm lớp bằng AI</Text><Text style={styles.aiText}>Mô tả nhu cầu để nhận lớp phù hợp từ dữ liệu thật.</Text></View><Sparkles size={22} color="#2463ae" /></Pressable>
        <Text style={styles.label}>Hình thức</Text><View style={styles.chips}>{[['', 'Tất cả'], ['ONLINE', 'Online'], ['OFFLINE', 'Trực tiếp']].map(([value, label]) => <Pressable key={value} onPress={() => patch({ teachingMode: value })} style={[styles.chip, (filters.teachingMode || '') === value && styles.chipActive]}><Text style={[(filters.teachingMode || '') === value ? styles.chipTextActive : styles.chipText]}>{label}</Text></Pressable>)}<Pressable onPress={() => patch({ availableOnly: !filters.availableOnly })} style={[styles.chip, filters.availableOnly && styles.chipActive]}><Text style={filters.availableOnly ? styles.chipTextActive : styles.chipText}>Còn chỗ</Text></Pressable></View>
        <Text style={styles.label}>Sắp xếp</Text><View style={styles.chips}>{sorts.map(item => <Pressable key={item.value} onPress={() => patch({ sort: item.value })} style={[styles.chip, filters.sort === item.value && styles.chipActive]}><Text style={filters.sort === item.value ? styles.chipTextActive : styles.chipText}>{item.label}</Text></Pressable>)}</View>
        {activeFilters ? <Pressable onPress={() => { setKeywordInput(''); setFilters({ page: 0, size: 9, sort: 'newest' }); }}><Text style={styles.clear}>Xóa bộ lọc ({activeFilters})</Text></Pressable> : null}
        <Text style={styles.result}>{query.isPending ? 'Đang tải lớp học...' : `${page?.totalElements || 0} lớp đang hiển thị`}</Text>
        {query.isError ? <View style={styles.notice}><Text style={styles.error}>{query.error.message}</Text><Pressable onPress={() => void query.refetch()}><Text style={styles.retry}>Thử lại</Text></Pressable></View> : null}
        {query.isPending ? <ActivityIndicator color="#2463ae" style={{ margin: 25 }} /> : null}
      </>}
      ListEmptyComponent={!query.isPending && !query.isError ? <View style={styles.notice}><Text style={styles.empty}>Chưa tìm thấy lớp phù hợp.</Text><Text style={styles.help}>Thử bỏ bớt bộ lọc hoặc từ khóa.</Text></View> : null}
      ListFooterComponent={page && page.totalPages > 1 ? <View style={styles.pager}><Pressable disabled={(filters.page || 0) <= 0} onPress={() => setFilters(current => ({ ...current, page: Math.max(0, (current.page || 0) - 1) }))} style={styles.pageButton}><Text>‹</Text></Pressable><Text style={styles.pageText}>Trang {(filters.page || 0) + 1}/{page.totalPages}</Text><Pressable disabled={(filters.page || 0) + 1 >= page.totalPages} onPress={() => setFilters(current => ({ ...current, page: (current.page || 0) + 1 }))} style={styles.pageButton}><Text>›</Text></Pressable></View> : null}
    />
  </AppShell>;
}

const styles = StyleSheet.create({
  content: { maxWidth: 620, width: '100%', alignSelf: 'center', padding: 18, paddingBottom: 38, flexGrow: 1 }, back: { color: base.muted, fontSize: 13, fontWeight: '700', marginBottom: 20 },
  eyebrow: { color: '#237d76', fontWeight: '800', fontSize: 11 }, heading: { color: base.ink, fontSize: 28, fontWeight: '900', marginTop: 6 }, intro: { color: base.muted, fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 18 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: base.line, borderRadius: 8, backgroundColor: '#fff', paddingLeft: 12 }, input: { flex: 1, minHeight: 50, color: base.ink }, searchButton: { width: 48, height: 48, backgroundColor: '#2463ae', alignItems: 'center', justifyContent: 'center', borderTopRightRadius: 7, borderBottomRightRadius: 7 },
  ai: { marginVertical: 14, padding: 15, backgroundColor: '#e8f1fb', borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 10 }, aiTitle: { color: base.ink, fontWeight: '800' }, aiText: { color: base.muted, fontSize: 12, marginTop: 4 },
  label: { color: base.ink, fontWeight: '800', fontSize: 13, marginTop: 9, marginBottom: 8 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { borderWidth: 1, borderColor: base.line, borderRadius: 7, paddingHorizontal: 11, paddingVertical: 9, backgroundColor: '#fff' }, chipActive: { backgroundColor: '#2463ae', borderColor: '#2463ae' }, chipText: { color: base.ink, fontSize: 12, fontWeight: '700' }, chipTextActive: { color: '#fff', fontSize: 12, fontWeight: '800' },
  clear: { color: base.danger, fontSize: 12, fontWeight: '800', marginTop: 12 }, result: { color: base.ink, fontSize: 18, fontWeight: '900', marginTop: 24, marginBottom: 12 },
  notice: { backgroundColor: '#fff', borderWidth: 1, borderColor: base.line, borderRadius: 8, padding: 18, gap: 8 }, error: { color: base.danger }, retry: { color: '#2463ae', fontWeight: '800' }, empty: { color: base.ink, fontWeight: '800' }, help: { color: base.muted, fontSize: 13 },
  pager: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 20, marginTop: 12 }, pageButton: { width: 44, height: 44, borderWidth: 1, borderColor: base.line, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, pageText: { color: base.ink, fontWeight: '700' },
});
