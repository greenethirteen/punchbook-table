// Client for the pickup endpoints in ../server.js.
// Debug builds talk to the local server through the Android emulator's host alias;
// set EXPO_PUBLIC_API_URL to point at another server (e.g. a phone on your Wi-Fi or production).
export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? 'http://10.0.2.2:3000' : 'https://punchbook.online')
).replace(/\/$/, '');

export type MenuItem = { id: string; category: string; name: string; desc: string; price: number; image?: string; available?: boolean;
  /** Kind of dish within its category (filter chips), e.g. "Cheese" in Kottu. */
  sub?: string;
  /** Shown in "Popular right now". */
  popular?: boolean };

/** A browsable menu group (tile) with its photo. Matches MenuItem.category. */
export type MenuGroup = { id: string; name: string; image: string };

export type Restaurant = {
  id: string;
  name: string;
  area: string;
  cuisine: string;
  prepMinutes: number;
  accent: string;
  cover: string;
  itemCount: number;
  /** Punchbook service fee for a pickup order from this restaurant, in LKR. */
  pickupFee?: number;
  /** False while the restaurant has paused new orders. Missing on older servers. */
  accepting?: boolean;
  /** True for restaurants that aren't on Punchbook yet; shown greyed out. */
  comingSoon?: boolean;
  menu?: MenuItem[];
  /** What it serves, lower case (e.g. 'kottu'), for the food circles on Home. */
  tags?: string[];
  /** Menu tiles; missing for restaurants with a short menu (then categories are used). */
  groups?: MenuGroup[];
};

export type PickupStatus = 'new' | 'preparing' | 'ready' | 'collected' | 'cancelled';
export type PaymentMethod = 'card' | 'justpay';
export type Fulfilment = 'pickup' | 'delivery';

/** Delivery is built but not launched yet: the app shows it as "Coming soon". Flip to true to open it. */
export const DELIVERY_ENABLED = false;

/** Flat delivery charge in LKR. The server applies the same amount. */
export const DELIVERY_FEE = 250;

/** Punchbook's flat service fee on app pickup orders (the server's figure wins: Restaurant.pickupFee). */
export const PICKUP_FEE = 30;

export type CustomerAddress = { line: string; details: string; lat: number; lng: number };

export type PickupOrder = {
  id: string;
  restaurantId: string;
  restaurantName: string;
  restaurantArea: string;
  items: { id: string; name: string; price: number; qty: number }[];
  total: number;
  /** Missing on orders placed before delivery existed, which were all pickup. */
  fulfilment?: Fulfilment;
  deliveryFee?: number;
  /** Punchbook's service fee on app pickup orders. */
  appFee?: number;
  customer: { name: string; phone: string; address?: CustomerAddress };
  note: string;
  pickupAt: string;
  asap: boolean;
  paymentMethod: PaymentMethod;
  paymentStatus: 'pending' | 'paid' | 'refunded' | 'refund_pending';
  orderStatus: PickupStatus;
  /** Delivery only: the food is packed and waiting for the rider. */
  kitchenReadyAt?: string;
  /** Delivery only: when the rider should arrive. */
  deliverBy?: string;
  cancelReason?: string;
  /** Set when the restaurant's POS has the order (e.g. a SambaPOS kitchen ticket). */
  pos?: { provider?: string; status?: 'synced' | 'error'; ticketNumber?: string };
  createdAt: string;
};

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Server images may be paths on the Punchbook server or full URLs. */
export const imageUrl = (src?: string) => (src && src.startsWith('/') ? API_URL + src : src);

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(API_URL + path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch {
    throw new ApiError('Can’t reach Punchbook. Check your connection and try again.', 0);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(data.error || 'Something went wrong. Please try again.', response.status);
  return data as T;
}

export const getRestaurants = () =>
  request<{ restaurants: Restaurant[] }>('/api/pickup/restaurants').then(d => d.restaurants);

export const getRestaurant = (id: string) =>
  request<{ restaurant: Restaurant & { menu: MenuItem[] } }>(`/api/pickup/restaurants/${encodeURIComponent(id)}`).then(
    d => d.restaurant,
  );

export const placeOrder = (body: {
  restaurantId: string;
  items: { id: string; qty: number }[];
  customer: { name: string; phone: string; address?: CustomerAddress };
  pickupAt: 'asap' | string;
  note: string;
  paymentMethod: PaymentMethod;
  fulfilment: Fulfilment;
}) => request<PickupOrder>('/api/pickup/orders', { method: 'POST', body: JSON.stringify(body) });

export const getOrder = (id: string) => request<PickupOrder>(`/api/pickup/orders/${encodeURIComponent(id)}`);

/** Asks the server to notify this phone about the order's progress. */
export const registerOrderPush = (orderId: string, token: string) =>
  request<{ ok: true }>(`/api/pickup/orders/${encodeURIComponent(orderId)}/push`, { method: 'POST', body: JSON.stringify({ token }) });

type PaymentResult = { ok: boolean; simulated?: boolean; redirectUrl?: string; order: PickupOrder };

export const payByCard = (orderId: string, returnUrl?: string) =>
  request<PaymentResult>('/api/payments/card', { method: 'POST', body: JSON.stringify({ orderId, returnUrl }) });

export const payByJustPay = (orderId: string) =>
  request<PaymentResult>('/api/payments/justpay/simulate', { method: 'POST', body: JSON.stringify({ orderId }) });

export const verifyPayment = (orderId: string) =>
  request<PaymentResult>('/api/payments/verify', { method: 'POST', body: JSON.stringify({ orderId }) });

// ---------- Customer sign-in (name + mobile, confirmed by SMS code when the server has SMS set up)
export type Customer = { id: string; name: string; phone: string; verified: boolean; createdAt: string };
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export const startSignIn = (name: string, phone: string) =>
  request<{ otp: true; resendIn?: number } | { otp: false; token: string; customer: Customer }>('/api/auth/start', {
    method: 'POST',
    body: JSON.stringify({ name, phone }),
  });

export const verifySignIn = (phone: string, code: string) =>
  request<{ token: string; customer: Customer }>('/api/auth/verify', { method: 'POST', body: JSON.stringify({ phone, code }) });

export const updateMe = (token: string, name: string) =>
  request<{ customer: Customer }>('/api/auth/me', { method: 'PATCH', headers: auth(token), body: JSON.stringify({ name }) });

export const deleteMe = (token: string) => request<{ ok: true }>('/api/auth/me', { method: 'DELETE', headers: auth(token) });
