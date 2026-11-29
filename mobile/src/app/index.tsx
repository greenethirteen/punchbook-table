import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FloatingNav, NAV_SPACE } from '@/components/FloatingNav';
import { BagIcon, CloseIcon, PinIcon, ScooterIcon, SearchIcon } from '@/components/icons';
import { Notice } from '@/components/ui';
import { DELIVERY_ENABLED, getRestaurants, imageUrl, type PickupOrder, type PickupStatus, type Restaurant } from '@/lib/api';
import { clock } from '@/lib/format';
import { colors, radius, serif } from '@/lib/theme';
import { useCart } from '@/state/cart';
import { useOrders } from '@/state/orders';

// Wide, sharp cover photos shipped with the app (credits in PHOTO-CREDITS.md); others use the server's cover.
const covers: Record<string, number> = {
  peppermint: require('../../assets/covers/peppermint.jpg'),
  amra: require('../../assets/covers/amra.jpg'),
  glounge: require('../../assets/covers/glounge.jpg'),
  kade: require('../../assets/covers/kade.jpg'),
  sunrise: require('../../assets/covers/sunrise.jpg'),
};

// Quick filters with a photo each, shown when at least one restaurant lists that cuisine.
type Photo = number | { uri: string };
const cravings: { name: string; photo: Photo }[] = [
  { name: 'Kottu', photo: require('../../assets/food/kottu.jpg') },
  { name: 'Rice', photo: { uri: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=300&q=70&auto=format&fit=crop' } },
  { name: 'Biryani', photo: { uri: 'https://images.unsplash.com/photo-1631515243349-e0cb75fb8d3a?w=300&q=70&auto=format&fit=crop' } },
  { name: 'Burgers', photo: require('../../assets/food/burger.jpg') },
  { name: 'Noodles', photo: { uri: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?w=300&q=70&auto=format&fit=crop' } },
  { name: 'Seafood', photo: { uri: 'https://images.unsplash.com/photo-1758972572427-fc3d4193bbd2?w=300&q=70&auto=format&fit=crop' } },
  { name: 'Curries', photo: { uri: 'https://images.unsplash.com/photo-1764304733301-3a9f335f0c67?w=300&q=70&auto=format&fit=crop' } },
  { name: 'Soups', photo: { uri: 'https://images.unsplash.com/photo-1618449840665-9ed506d73a34?w=300&q=70&auto=format&fit=crop' } },
  { name: 'Desserts', photo: require('../../assets/food/sweets.jpg') },
  { name: 'Waffles', photo: { uri: 'https://images.unsplash.com/photo-1673551494277-92204546b504?w=300&q=70&auto=format&fit=crop' } },
  { name: 'Coffee', photo: require('../../assets/food/drinks.jpg') },
];
const serves = (r: Restaurant, c: string) => !!r.tags?.includes(c.toLowerCase()) || r.cuisine.toLowerCase().includes(c.toLowerCase());

const steps: PickupStatus[] = ['new', 'preparing', 'ready', 'collected'];

export default function Home() {
  const insets = useSafeAreaInsets();
  const { activeOrders } = useOrders();
  const { fulfilment, setFulfilment } = useCart();
  const [restaurants, setRestaurants] = useState<Restaurant[] | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [craving, setCraving] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRestaurants(await getRestaurants());
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const chips = useMemo(() => cravings.filter(c => restaurants?.some(r => serves(r, c.name))), [restaurants]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (restaurants ?? []).filter(
      r => (!craving || serves(r, craving)) && (!q || `${r.name} ${r.cuisine} ${r.area}`.toLowerCase().includes(q)),
    );
  }, [restaurants, query, craving]);
  const open = shown.filter(r => !r.comingSoon), soon = shown.filter(r => r.comingSoon);
  const hour = new Date().getHours();
  const hello = hour < 11 ? 'Morning!' : hour < 16 ? 'Lunch?' : 'Hungry?';

  const delivery = fulfilment === 'delivery';

  const header = (
    <View>
      <View style={styles.brandRow}>
        <Text style={styles.brand}>
          punchbook<Text style={{ color: colors.accent }}>.</Text>
        </Text>
        <View style={styles.ordersButton} accessibilityLabel="Location: Negombo">
          <PinIcon size={16} color={colors.green} />
          <Text style={styles.ordersText}>Negombo</Text>
        </View>
      </View>

      <Text style={styles.title}>
        {hello} Pick up at{'\n'}
        <Text style={styles.serif}>menu prices.</Text>
      </Text>

      <View style={styles.search}>
        <SearchIcon color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search restaurants or food"
          placeholderTextColor="#8a8980"
          accessibilityLabel="Search restaurants or food"
          returnKeyType="search"
          style={styles.searchInput}
        />
        {!!query && (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} hitSlop={10}>
            <CloseIcon size={18} color={colors.muted} />
          </Pressable>
        )}
      </View>

      <View style={styles.toggle} accessibilityRole="radiogroup" accessibilityLabel="Pickup or delivery">
        {(['pickup', 'delivery'] as const).map(f => {
          const on = fulfilment === f;
          const soon = f === 'delivery' && !DELIVERY_ENABLED;
          const Glyph = f === 'pickup' ? BagIcon : ScooterIcon;
          return (
            <Pressable
              key={f}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: soon }}
              accessibilityLabel={soon ? 'Delivery, coming soon' : undefined}
              disabled={soon}
              onPress={() => setFulfilment(f)}
              style={[styles.toggleOption, on && styles.toggleOn]}
            >
              <Glyph size={18} color={on ? '#fff' : soon ? '#a3a198' : '#3d3c36'} />
              <Text style={[styles.toggleText, on && { color: '#fff' }, soon && { color: '#a3a198' }]}>{f === 'pickup' ? 'Pickup' : 'Delivery'}</Text>
              {soon && <Text style={styles.soonTag}>SOON</Text>}
            </Pressable>
          );
        })}
      </View>

      {/* Newest live order only; the rest are a tap away so the menu isn't pushed off screen. */}
      {activeOrders[0] && <LiveOrder order={activeOrders[0]} />}
      {activeOrders.length > 1 && (
        <Link href="/orders" asChild>
          <Pressable accessibilityRole="link" style={styles.liveMore}>
            <Text style={styles.liveMoreText}>
              +{activeOrders.length - 1} more live order{activeOrders.length > 2 ? 's' : ''} →
            </Text>
          </Pressable>
        </Link>
      )}

      {chips.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipsRow}>
          {chips.map(c => {
            const on = craving === c.name;
            return (
              <Pressable
                key={c.name}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={c.name}
                onPress={() => setCraving(on ? null : c.name)}
                style={styles.crave}
              >
                <View style={[styles.craveRing, on && styles.craveRingOn]}>
                  <Image source={c.photo} style={styles.craveImg} contentFit="cover" />
                </View>
                <Text style={[styles.craveText, on && styles.craveTextOn]}>{c.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <View style={styles.secRow}>
        <Text style={styles.heading}>{craving || query ? 'Results' : 'Open now'}</Text>
        <Text style={styles.secNote}>Menu prices</Text>
      </View>
      {!!error && <Notice message={error} onRetry={load} />}
      {!restaurants && !error && <ActivityIndicator color={colors.ink} style={{ marginTop: 40 }} />}
      {restaurants && shown.length === 0 && (
        <Text style={styles.empty}>No restaurants match. Try another dish or clear the filters.</Text>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
    <FlatList
      data={open}
      keyExtractor={r => r.id}
      ListHeaderComponent={header}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.list, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + NAV_SPACE }]}
      ListFooterComponent={
        soon.length > 0 ? (
          <View>
            <Text style={[styles.heading, { marginTop: 14 }]}>Coming soon</Text>
            {soon.map(r => (
              <View key={r.id} style={styles.soonRow} accessibilityLabel={`${r.name}, coming soon`}>
                <Image source={covers[r.id] ?? { uri: imageUrl(r.cover) }} style={styles.soonImg} contentFit="cover" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.soonName}>{r.name}</Text>
                  <Text style={styles.cardMeta} numberOfLines={1}>{r.cuisine} · {r.area}</Text>
                </View>
                <Text style={styles.soonPill}>Soon</Text>
              </View>
            ))}
          </View>
        ) : null
      }
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      renderItem={({ item }) => <RestaurantCard restaurant={item} delivery={delivery} />}
    />
    <FloatingNav active="home" badge={activeOrders.length} />
    </View>
  );
}

function LiveOrder({ order: o }: { order: PickupOrder }) {
  const delivery = o.fulfilment === 'delivery';
  const labels = delivery ? ['Received', 'Preparing', 'On the way', 'Delivered'] : ['Received', 'Preparing', 'Ready', 'Collected'];
  const current = steps.indexOf(o.orderStatus);
  const waitingForRider = delivery && o.orderStatus === 'preparing' && !!o.kitchenReadyAt;
  const title = {
    new: `Order received by ${o.restaurantName}`,
    preparing: waitingForRider ? `Packed at ${o.restaurantName}` : `Being prepared at ${o.restaurantName}`,
    ready: delivery ? `On its way from ${o.restaurantName}` : `Ready at ${o.restaurantName}`,
    collected: 'Enjoy your food',
    cancelled: 'Order cancelled',
  }[o.orderStatus];
  const sub =
    o.orderStatus === 'ready'
      ? delivery
        ? `The rider is on the way · arriving around ${clock(o.deliverBy || o.pickupAt)}`
        : `Show ${o.id} at the counter`
      : `${waitingForRider ? 'Waiting for the rider · ' : ''}${delivery ? 'Arriving' : 'Ready'} around ${clock(delivery && o.deliverBy ? o.deliverBy : o.pickupAt)}${o.pos?.status === 'synced' && !waitingForRider ? ' · Sent to the kitchen ✓' : ''}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}. Open order.`}
      onPress={() => router.push({ pathname: '/order/[id]', params: { id: o.id } })}
      style={({ pressed }) => [styles.live, pressed && { opacity: 0.92 }]}
    >
      <View style={styles.liveTop}>
        <View style={styles.liveTag}>
          <View style={styles.liveDot} />
          <Text style={styles.liveTagText}>Live order</Text>
        </View>
        <Text style={styles.liveCode}>{o.id}</Text>
      </View>
      <Text style={styles.liveTitle}>{title}</Text>
      <Text style={styles.liveSub}>{sub}</Text>
      <View style={styles.progress}>
        {labels.map((l, i) => (
          <View key={l} style={{ flex: 1 }}>
            <View style={[styles.bar, i <= current && styles.barDone]} />
            <Text style={[styles.barLabel, i === current && styles.barLabelNow]}>{l}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

function RestaurantCard({ restaurant: r, delivery }: { restaurant: Restaurant; delivery: boolean }) {
  const closed = r.accepting === false;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${r.name}, ${r.cuisine}, ${r.area}, ready in about ${r.prepMinutes} minutes`}
      onPress={() => router.push({ pathname: '/restaurant/[id]', params: { id: r.id } })}
      style={({ pressed }) => [styles.feat, pressed && { transform: [{ scale: 0.985 }] }]}
    >
      <Image source={covers[r.id] ?? { uri: imageUrl(r.cover) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
      <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)']} locations={[0.35, 1]} style={StyleSheet.absoluteFill} />
      {closed ? (
        <View style={styles.closedPill} accessibilityLabel="Closed">
          <View style={styles.closedDot} />
          <Text style={styles.closedText}>Closed</Text>
        </View>
      ) : (
        <Text style={styles.featTag}>MENU PRICES</Text>
      )}
      <View style={styles.featMeta}>
        <View style={{ flex: 1 }}>
          <Text style={styles.featName}>{r.name}</Text>
          <Text style={styles.featCuisine} numberOfLines={1}>{r.cuisine}</Text>
        </View>
        <View style={styles.featMins}>
          <Text style={styles.featMinsValue}>{r.prepMinutes}</Text>
          <Text style={styles.featMinsUnit}>{delivery ? 'min prep' : 'min'}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 18, gap: 14 },
  closed: { marginTop: 4, fontSize: 12, fontWeight: '800', color: colors.error },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontSize: 24, fontWeight: '900', letterSpacing: -0.8, color: colors.ink },
  ordersButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    minHeight: 44,
  },
  ordersText: { fontWeight: '700', fontSize: 14, color: colors.ink },
  title: { fontSize: 34, lineHeight: 36, fontWeight: '800', letterSpacing: -1.6, color: colors.ink, marginTop: 16 },
  serif: { fontFamily: serif, fontWeight: '400', fontSize: 40, letterSpacing: -0.5, color: colors.green },
  crave: { alignItems: 'center', gap: 6, width: 62 },
  craveRing: { width: 62, height: 62, borderRadius: 31, padding: 2, borderWidth: 2, borderColor: 'transparent' },
  craveRingOn: { borderColor: colors.green },
  craveImg: { width: '100%', height: '100%', borderRadius: 30 },
  craveText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  craveTextOn: { color: colors.ink, fontWeight: '800' },
  secRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 16, marginBottom: 2 },
  secNote: { fontSize: 12, fontWeight: '800', color: colors.green },
  feat: { height: 210, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.line, shadowColor: '#3c2814', shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 14 }, elevation: 6 },
  featTag: { position: 'absolute', top: 14, left: 14, backgroundColor: '#fff', color: colors.green, fontSize: 11, fontWeight: '900', letterSpacing: 0.4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, overflow: 'hidden' },
  closedPill: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#e5484d', borderRadius: 99, paddingLeft: 10, paddingRight: 12, paddingVertical: 6 },
  closedDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff' },
  closedText: { color: '#fff', fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  featMeta: { position: 'absolute', left: 16, right: 16, bottom: 14, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  featName: { fontSize: 24, fontWeight: '800', letterSpacing: -0.6, color: '#fff' },
  featCuisine: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  featMins: { alignItems: 'center', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  featMinsValue: { fontSize: 18, fontWeight: '900', color: '#fff', lineHeight: 20 },
  featMinsUnit: { fontSize: 10, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
  soonRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 20, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, marginTop: 10 },
  soonImg: { width: 56, height: 56, borderRadius: 14, backgroundColor: colors.line },
  soonName: { fontSize: 16, fontWeight: '800', color: colors.ink },
  soonPill: { fontSize: 11, fontWeight: '800', color: '#5a4410', backgroundColor: '#f3e3bd', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, overflow: 'hidden' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    minHeight: 48,
    marginTop: 14,
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.ink, paddingVertical: 12 },
  toggle: { flexDirection: 'row', gap: 3, backgroundColor: '#e8e4d8', borderRadius: 12, padding: 3, marginTop: 10 },
  toggleOption: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 38, borderRadius: 10 },
  toggleOn: { backgroundColor: colors.ink },
  soonTag: { fontSize: 10, fontWeight: '900', letterSpacing: 0.6, color: colors.accent, backgroundColor: '#ffe9e1', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  toggleText: { fontSize: 14, fontWeight: '700', color: '#3d3c36' },
  live: { backgroundColor: colors.ink, borderRadius: 20, padding: 16, marginTop: 16 },
  liveTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3fd18b' },
  liveTagText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: '#a8e3c6' },
  liveCode: { fontSize: 12, color: '#c9c7bd' },
  liveTitle: { fontSize: 21, fontWeight: '900', letterSpacing: -0.5, color: '#fff', marginTop: 8 },
  liveSub: { fontSize: 14, color: '#d8d6cc', marginTop: 4 },
  liveMore: { alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 4, minHeight: 44, justifyContent: 'center' },
  liveMoreText: { fontSize: 14, fontWeight: '800', color: colors.green },
  progress: { flexDirection: 'row', gap: 6, marginTop: 14 },
  bar: { height: 6, borderRadius: 3, backgroundColor: '#4a4a43' },
  barDone: { backgroundColor: '#3fd18b' },
  barLabel: { fontSize: 11, color: '#b5b3a9', marginTop: 6 },
  barLabelNow: { color: '#fff', fontWeight: '800' },
  section: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: colors.muted,
    marginTop: 24,
  },
  chipsRow: { marginHorizontal: -18, marginTop: 14, flexGrow: 0 },
  chips: { gap: 12, paddingHorizontal: 18 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  heading: { fontSize: 21, fontWeight: '900', letterSpacing: -0.5, color: colors.ink },
  empty: { fontSize: 14, color: colors.muted, marginTop: 10 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  cover: { height: 170, backgroundColor: colors.line },
  cardSoon: { opacity: 0.55 },
  coverSoon: { opacity: 0.6 },
  soonVeil: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(240,240,240,0.35)' },
  soonBadge: { backgroundColor: colors.ink, color: '#fff', fontSize: 13, fontWeight: '800', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, overflow: 'hidden' },
  cardBody: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16 },
  cardTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.4, color: colors.ink },
  cardMeta: { fontSize: 14, color: colors.muted, marginTop: 3 },
  cardArea: { fontSize: 13, color: colors.muted, marginTop: 3 },
  minutes: { alignItems: 'center', backgroundColor: colors.paper, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8, minWidth: 52 },
  minutesValue: { fontSize: 18, fontWeight: '900', color: colors.ink, lineHeight: 20 },
  minutesUnit: { fontSize: 11, color: colors.muted, marginTop: 2 },
});
