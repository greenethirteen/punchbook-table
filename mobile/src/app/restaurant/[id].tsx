import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CloseIcon, SearchIcon } from '@/components/icons';
import { Notice, Stepper } from '@/components/ui';
import { getRestaurant, imageUrl, type MenuGroup, type MenuItem, type Restaurant } from '@/lib/api';
import { money } from '@/lib/format';
import { colors, serif } from '@/lib/theme';
import { useCart } from '@/state/cart';

type FullRestaurant = Restaurant & { menu: MenuItem[] };
const RED = '#e5484d';

/**
 * A restaurant's menu: "What are you craving?", Popular right now, then a tile per group.
 * Tapping a tile shows just that group (with filter chips by kind of dish); search covers everything.
 */
export default function RestaurantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const cart = useCart();
  const [restaurant, setRestaurant] = useState<FullRestaurant | null>(null);
  const [error, setError] = useState('');
  const [group, setGroup] = useState<string | null>(null);
  const [sub, setSub] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try {
      setRestaurant(await getRestaurant(id));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  // Android back closes an open group first.
  useEffect(() => {
    const s = BackHandler.addEventListener('hardwareBackPress', () => (group ? (setGroup(null), true) : false));
    return () => s.remove();
  }, [group]);

  const menu = useMemo(() => restaurant?.menu ?? [], [restaurant]);
  // Restaurants without groups get one tile per category, using the first dish's photo.
  const groups: MenuGroup[] = useMemo(() => {
    if (restaurant?.groups?.length) return restaurant.groups;
    return [...new Set(menu.map(m => m.category))].map(c => ({ id: c, name: c, image: menu.find(m => m.category === c && m.image)?.image ?? restaurant?.cover ?? '' }));
  }, [restaurant, menu]);
  const popular = useMemo(() => {
    const p = menu.filter(m => m.popular);
    return p.length ? p : menu.filter(m => m.image).slice(0, 8);
  }, [menu]);
  // "Classic" first, then the menu's own order.
  const subs = useMemo(() => {
    if (!group) return [];
    const all = [...new Set(menu.filter(m => m.category === group).map(m => m.sub).filter(Boolean) as string[])];
    return all.sort((a, b) => (b === 'Classic' ? 1 : 0) - (a === 'Classic' ? 1 : 0));
  }, [menu, group]);
  const q = query.trim().toLowerCase();
  const list = q
    ? menu.filter(m => `${m.name} ${m.desc} ${m.category} ${m.sub ?? ''}`.toLowerCase().includes(q))
    : group
      ? menu.filter(m => m.category === group && (!sub || m.sub === sub))
      : [];
  const open = restaurant?.accepting !== false;
  const bagHere = cart.restaurant?.id === id && cart.count > 0;
  const qty = (itemId: string) => (cart.restaurant?.id === id ? cart.qtyOf(itemId) : 0);

  const add = (item: MenuItem) => {
    if (!restaurant || cart.add(restaurant, item)) return;
    Alert.alert('Start a new bag?', `Your bag has items from ${cart.restaurant?.name}. Clear it to order from ${restaurant.name}?`, [
      { text: 'Keep bag', style: 'cancel' },
      { text: 'New bag', style: 'destructive', onPress: () => cart.startNew(restaurant, item) },
    ]);
  };
  const openGroup = (g: string) => {
    setGroup(g);
    setSub(null);
    setQuery('');
  };
  const goBack = () => (group ? setGroup(null) : router.canGoBack() ? router.back() : router.replace('/'));

  if (!restaurant)
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 12, paddingHorizontal: 18 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={styles.back}>
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <View style={{ marginTop: 40 }}>{error ? <Notice message={error} onRetry={load} /> : <ActivityIndicator color={colors.ink} />}</View>
      </View>
    );

  const closedPill = !open && (
    <View style={styles.closed} accessibilityLabel="Closed">
      <View style={styles.closedDot} />
      <Text style={styles.closedText}>Closed</Text>
    </View>
  );

  const search = (
    <View style={styles.search}>
      <SearchIcon color={colors.muted} />
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search kottu, biryani, prawns…"
        placeholderTextColor="#8a8073"
        accessibilityLabel="Search the menu"
        returnKeyType="search"
        style={styles.searchInput}
      />
      {!!query && (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={10}>
          <CloseIcon size={18} color={colors.muted} />
        </Pressable>
      )}
    </View>
  );

  // ----- Home of the menu: photo banner with a big name, chips, search
  const homeHeader = (
    <View>
      <View style={{ height: 250 + insets.top }}>
        <Image source={{ uri: imageUrl(restaurant.cover) }} style={StyleSheet.absoluteFill} contentFit="cover" />
        <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.8)']} locations={[0, 0.35, 0.6, 1]} style={StyleSheet.absoluteFill} />
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={[styles.back, styles.backDark, { position: 'absolute', left: 16, top: insets.top + 10 }]}>
          <Text style={[styles.backText, { color: '#fff' }]}>‹</Text>
        </Pressable>
        <View style={styles.heroText}>
          {closedPill}
          <Text style={styles.heroName} numberOfLines={2}>{restaurant.name}</Text>
          <Text style={styles.heroMeta} numberOfLines={1}>{restaurant.cuisine} · {restaurant.area.split(' · ')[0]}</Text>
        </View>
      </View>
      <View style={styles.infoChips}>
        <Text style={[styles.infoChip, styles.infoChipGreen]}>Menu prices</Text>
        <Text style={styles.infoChip}>⏱ {restaurant.prepMinutes} min</Text>
        <Text style={styles.infoChip}>Pickup</Text>
      </View>
      {search}
    </View>
  );

  const home = (
    <View>
      {popular.length > 0 && (
        <>
          <View style={styles.secRow}>
            <Text style={styles.sec}>Popular right now</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, gap: 12 }}>
            {popular.map(item => (
              <View key={item.id} style={{ width: 150 }}>
                <View>
                  <Image source={{ uri: imageUrl(item.image) }} style={styles.popImg} contentFit="cover" transition={150} />
                  {open && (
                    <View style={styles.popAdd}>
                      <Stepper label={item.name} qty={qty(item.id)} onAdd={() => add(item)} onRemove={() => cart.remove(item.id)} />
                    </View>
                  )}
                </View>
                <Text style={styles.popName} numberOfLines={2}>{item.name}</Text>
                <Text style={styles.popPrice}>{money(item.price)}</Text>
              </View>
            ))}
          </ScrollView>
        </>
      )}
      <View style={styles.secRow}>
        <Text style={styles.sec}>Browse the menu</Text>
      </View>
      <View style={styles.tiles}>
        {groups.map(g => {
          const n = menu.filter(m => m.category === g.name).length;
          return (
            <Pressable
              key={g.id}
              accessibilityRole="button"
              accessibilityLabel={`${g.name}, ${n} dishes`}
              onPress={() => openGroup(g.name)}
              style={({ pressed }) => [styles.tile, pressed && { transform: [{ scale: 0.98 }] }]}
            >
              <Image source={{ uri: imageUrl(g.image) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
              <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)']} locations={[0.3, 1]} style={StyleSheet.absoluteFill} />
              <Text style={styles.tileName}>{g.name}</Text>
              <Text style={styles.tileCount}>{n} dishes</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  // ----- One group (or search results)
  const groupImage = groups.find(g => g.name === group)?.image;
  const groupHeader = (
    <View>
      <View style={{ height: 150 + insets.top }}>
        <Image source={{ uri: imageUrl(groupImage ?? restaurant.cover) }} style={StyleSheet.absoluteFill} contentFit="cover" />
        <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0.1)', colors.paper]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
        <Pressable accessibilityRole="button" accessibilityLabel="Back to menu" onPress={goBack} style={[styles.back, styles.backDark, { position: 'absolute', left: 16, top: insets.top + 10 }]}>
          <Text style={[styles.backText, { color: '#fff' }]}>‹</Text>
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: 18, marginTop: -26 }}>
        <View style={styles.nameRow}>
          <Text style={styles.small}>{restaurant.name}</Text>
          {closedPill}
        </View>
        <Text style={styles.groupTitle}>
          {group} <Text style={styles.groupCount}>{menu.filter(m => m.category === group).length} dishes</Text>
        </Text>
      </View>
      {subs.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {[null, ...subs].map(s => {
            const on = sub === s;
            return (
              <Pressable key={s ?? 'all'} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setSub(s)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && { color: '#fff' }]}>{s ?? 'All'}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );

  const showingList = !!q || !!group;
  return (
    <View style={styles.screen}>
      <FlatList
        data={showingList ? list : []}
        keyExtractor={m => m.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          q ? (
            <View>
              {homeHeader}
              <Text style={[styles.sec, { marginHorizontal: 18, marginTop: 18, marginBottom: 4 }]}>{list.length ? `Results for “${query.trim()}”` : 'No dishes match'}</Text>
            </View>
          ) : group ? (
            groupHeader
          ) : (
            <View>
              {homeHeader}
              {home}
            </View>
          )
        }
        contentContainerStyle={{ paddingBottom: insets.bottom + (bagHere || !open ? 110 : 30) }}
        renderItem={({ item }) => (
          <View style={styles.item}>
            <Image source={{ uri: imageUrl(item.image) }} style={styles.itemImg} contentFit="cover" transition={150} />
            <View style={styles.itemBody}>
              <Text style={styles.itemName}>{item.name}</Text>
              {!!item.desc && (
                <Text style={styles.itemDesc} numberOfLines={2}>
                  {item.desc}
                </Text>
              )}
              <Text style={styles.price}>{money(item.price)}</Text>
            </View>
            {open && item.available !== false && <Stepper label={item.name} qty={qty(item.id)} onAdd={() => add(item)} onRemove={() => cart.remove(item.id)} />}
            {item.available === false && <Text style={styles.soldOut}>Sold out</Text>}
          </View>
        )}
      />
      {!open ? (
        <View style={[styles.closedBar, { bottom: insets.bottom + 16 }]}>
          <View style={styles.closedDotRed} />
          <Text style={styles.closedBarText}>
            <Text style={{ fontWeight: '800', color: colors.ink }}>Closed right now.</Text> Browse the menu anytime.
          </Text>
        </View>
      ) : (
        bagHere && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/checkout')} style={[styles.bagBar, { bottom: insets.bottom + 16 }]}>
            <Text style={styles.bagLabel}>
              View bag · {cart.count} item{cart.count === 1 ? '' : 's'}
            </Text>
            <Text style={styles.bagTotal}>{money(cart.total)}</Text>
          </Pressable>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18 },
  back: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  backDark: { backgroundColor: 'rgba(0,0,0,0.4)', borderWidth: 0 },
  backText: { fontSize: 28, fontWeight: '600', color: colors.ink, marginTop: -3 },
  heroText: { position: 'absolute', left: 18, right: 18, bottom: 16, alignItems: 'flex-start', gap: 6 },
  heroName: { fontSize: 40, lineHeight: 42, fontWeight: '800', letterSpacing: -1.8, color: '#fff' },
  heroMeta: { fontSize: 13, color: 'rgba(255,255,255,0.9)' },
  infoChips: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, marginTop: 14 },
  infoChip: { fontSize: 12, fontWeight: '700', color: colors.ink, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 99, overflow: 'hidden' },
  infoChipGreen: { backgroundColor: colors.green, borderColor: colors.green, color: '#fff' },
  logo: { width: 46, height: 46, borderRadius: 12, backgroundColor: colors.line },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5, color: colors.ink, flexShrink: 1 },
  meta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  closed: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: RED, borderRadius: 99, paddingLeft: 8, paddingRight: 10, paddingVertical: 4 },
  closedDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  closedText: { color: '#fff', fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  craving: { fontSize: 34, lineHeight: 38, fontWeight: '800', letterSpacing: -1.6, color: colors.ink, marginTop: 22, paddingHorizontal: 18 },
  serif: { fontFamily: serif, fontWeight: '400', fontSize: 40, color: colors.green },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 14, paddingHorizontal: 14, minHeight: 48, marginTop: 12, marginHorizontal: 18 },
  searchInput: { flex: 1, fontSize: 15, color: colors.ink, paddingVertical: 12 },
  secRow: { paddingHorizontal: 18, marginTop: 24, marginBottom: 10 },
  sec: { fontSize: 19, fontWeight: '800', letterSpacing: -0.4, color: colors.ink },
  popImg: { width: 150, height: 150, borderRadius: 22, backgroundColor: colors.line },
  popAdd: { position: 'absolute', right: 6, bottom: 6 },
  popName: { fontSize: 14, fontWeight: '800', color: colors.ink, marginTop: 8 },
  popPrice: { fontSize: 13, color: colors.muted, marginTop: 1 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 18 },
  tile: { width: '48.5%', flexGrow: 1, height: 104, borderRadius: 20, overflow: 'hidden', justifyContent: 'flex-end', padding: 12, backgroundColor: colors.line },
  tileName: { color: '#fff', fontSize: 16, fontWeight: '800' },
  tileCount: { color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 1 },
  small: { fontSize: 12, fontWeight: '700', color: colors.muted },
  groupTitle: { fontSize: 32, fontWeight: '800', letterSpacing: -1.4, color: colors.ink, marginTop: 2 },
  groupCount: { fontSize: 15, fontWeight: '600', letterSpacing: 0, color: colors.muted },
  chips: { paddingHorizontal: 18, paddingVertical: 14, gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 14, minHeight: 38, justifyContent: 'center', borderRadius: 99 },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontWeight: '700', fontSize: 13, color: colors.ink },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 10 },
  itemImg: { width: 78, height: 78, borderRadius: 16, backgroundColor: colors.line },
  itemBody: { flex: 1, alignSelf: 'stretch', justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: 10 },
  itemName: { fontSize: 15, fontWeight: '800', color: colors.ink },
  itemDesc: { fontSize: 12.5, lineHeight: 17, color: colors.muted, marginTop: 2 },
  price: { fontSize: 14, fontWeight: '800', color: colors.ink, marginTop: 5 },
  soldOut: { fontSize: 11, fontWeight: '800', color: colors.muted, textTransform: 'uppercase' },
  bagBar: { position: 'absolute', left: 16, right: 16, height: 58, borderRadius: 18, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 18, paddingRight: 10, elevation: 8, shadowColor: colors.accent, shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 10 } },
  bagLabel: { color: '#fff', fontWeight: '800', fontSize: 15 },
  bagTotal: { color: '#fff', fontWeight: '800', fontSize: 15, backgroundColor: 'rgba(0,0,0,0.18)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, overflow: 'hidden' },
  closedBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: '#f3c9cb', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14, elevation: 6 },
  closedDotRed: { width: 9, height: 9, borderRadius: 5, backgroundColor: RED },
  closedBarText: { flex: 1, fontSize: 14, color: colors.muted },
});
