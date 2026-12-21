import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './supabase';

// Shared by the app and web (keep both copies identical). The generated
// database types predate the stays migration, so stays access goes through
// an untyped client here.
export const stayDb = supabase as unknown as SupabaseClient;

export type StayKind = 'hotel' | 'guest_house' | 'apartment' | 'lodge';
export const STAY_KINDS: StayKind[] = ['hotel', 'guest_house', 'apartment', 'lodge'];
/**
 * What a unit type is; labels under stays.units.kinds.<key>. Every stay is
 * booked by unit, so a house rented whole is one unit of kind 'house'.
 */
export type UnitKind = 'room' | 'suite' | 'studio' | 'apartment' | 'house';
export const UNIT_KINDS: UnitKind[] = ['room', 'suite', 'studio', 'apartment', 'house'];
/**
 * What a stay can offer guests, stored as these keys in properties.amenities.
 * Labels live under stays.amenities.<key>; older free-text amenities show as typed.
 */
export const STAY_AMENITIES = [
  'wifi', 'parking', 'air_conditioning', 'hot_water', 'breakfast', 'restaurant',
  'pool', 'backup_power', 'tv', 'security', 'laundry', 'kitchen',
] as const;
export type StayAmenity = (typeof STAY_AMENITIES)[number];
export type BlockReason = 'offline_booking' | 'maintenance' | 'other';
export type StayStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'expired';
/** Deposit lifecycle: due after the host accepts, paid by the guest, released to the host on check-in day. */
export type StayPaymentStatus = 'not_required' | 'due' | 'paid' | 'released' | 'refund_due' | 'refunded';

export interface StayRoomType {
  id: string;
  property_id: string;
  name: string;
  description: string;
  nightly_price: number;
  max_guests: number;
  beds: string;
  amenities: string[];
  sort_order: number;
  active: boolean;
  /** Room, suite, studio, apartment or house (stay_layout migration). Defaults to room. */
  unit_kind?: UnitKind;
  /** Up to 6 photo URLs (stay_room_photos migration); absent before it runs. */
  images?: string[];
}

export interface StayRoom {
  id: string;
  room_type_id: string;
  property_id: string;
  label: string;
  active: boolean;
}

export interface StayBooking {
  id: string;
  property_id: string;
  room_type_id: string;
  room_id: string;
  kind: 'guest' | 'block';
  guest_id: string | null;
  status: StayStatus;
  check_in: string;
  check_out: string;
  guests: number;
  nightly_price: number;
  total_amount: number;
  guest_note: string;
  host_note: string;
  block_reason: BlockReason | null;
  expires_at: string | null;
  created_at: string;
  deposit_amount: number;
  commission_amount: number;
  payment_status: StayPaymentStatus;
  payment_due_at: string | null;
  /** Six-character code the guest shows the host on arrival (made by the database). */
  booking_code?: string | null;
  /** When the host confirmed the guest's arrival with the code. */
  checked_in_at?: string | null;
  /** What the guest gets back after a cancellation (sent by an admin). */
  refund_amount?: number;
  property?: { id: string; title: string; location: string; town: string | null; images: string[] | null; owner_id: string; check_in_time: string | null; check_out_time: string | null } | null;
  room_type?: { name: string } | null;
  room?: { label: string } | null;
  guest?: { id: string; full_name: string | null; avatar_url: string | null; phone: string | null } | null;
}

export interface RoomAvailability {
  room_type_id: string;
  name: string;
  description: string;
  nightly_price: number;
  max_guests: number;
  beds: string;
  amenities: string[];
  total_rooms: number;
  available_rooms: number;
  images?: string[];
}

// ---------------------------------------------------------------------------
// Dates. Stays are nights [check_in, check_out) as local calendar days.
// ---------------------------------------------------------------------------
export const toISODate = (d: Date) => {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
};
export const fromISODate = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s: string, n: number) => {
  const d = fromISODate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
};
export const todayISO = () => toISODate(new Date());
export const nightsBetween = (checkIn: string, checkOut: string) =>
  Math.round((fromISODate(checkOut).getTime() - fromISODate(checkIn).getTime()) / 86400000);
export const formatStayDay = (s: string, locale: string) =>
  fromISODate(s).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
export const formatStayRange = (checkIn: string, checkOut: string, locale: string) => {
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
  return `${fromISODate(checkIn).toLocaleDateString(locale, opts)} – ${fromISODate(checkOut).toLocaleDateString(locale, opts)}`;
};
export const formatTime = (t: string | null | undefined) => (t ? t.slice(0, 5) : null);

/** True when the night `day` falls inside the booking. */
export const coversNight = (b: Pick<StayBooking, 'check_in' | 'check_out'>, day: string) =>
  b.check_in <= day && day < b.check_out;

const depositLapsed = (b: Pick<StayBooking, 'payment_status' | 'payment_due_at'>) =>
  b.payment_status === 'due' && !!b.payment_due_at && new Date(b.payment_due_at) <= new Date();

/** An active booking or block holds its room (lapsed requests and unpaid deposits do not). */
export const isHolding = (b: Pick<StayBooking, 'status' | 'expires_at' | 'payment_status' | 'payment_due_at'>) =>
  (b.status === 'confirmed' && !depositLapsed(b)) ||
  (b.status === 'pending' && (!b.expires_at || new Date(b.expires_at) > new Date()));

export type StayDisplayStatus = StayStatus | 'completed' | 'staying' | 'awaiting_payment';

/** Display status: accepted-but-unpaid reads as awaiting payment; finished stays read as completed. */
export const displayStatus = (b: StayBooking): StayDisplayStatus => {
  if (b.status === 'pending' && b.expires_at && new Date(b.expires_at) <= new Date()) return 'expired';
  if (b.status !== 'confirmed') return b.status;
  if (b.payment_status === 'due') return depositLapsed(b) ? 'expired' : 'awaiting_payment';
  const today = todayISO();
  if (b.check_out <= today) return 'completed';
  if (b.check_in <= today) return 'staying';
  return 'confirmed';
};

/** The booking code the guest and host both see (older bookings fall back to the id). */
export const stayRef = (b: Pick<StayBooking, 'id'> & { booking_code?: string | null }) =>
  b.booking_code || `#${String(b.id).slice(0, 8).toUpperCase()}`;

/** Supabase errors from the stay functions carry a readable message. */
export const stayErrorMessage = (error: unknown, fallback: string) => {
  const message = (error as { message?: string } | null)?.message;
  if (!message) return fallback;
  if (message.includes('stay_bookings_no_overlap')) return fallback;
  // Raw Postgres constraint text is never useful to a host or guest.
  if (/duplicate key|violates .* constraint/i.test(message)) return fallback;
  return message;
};

// ---------------------------------------------------------------------------
// Payment terms. Mirrors public.stay_booking_terms in the database.
// ---------------------------------------------------------------------------
export interface StayTerms {
  payments_enabled: boolean;
  commission_bps: number;
  free_cancel_days: number;
  /** Share of the room price (total minus commission) refunded on a late guest cancellation. */
  late_refund_bps: number;
}
export const NO_DEPOSIT_TERMS: StayTerms = { payments_enabled: false, commission_bps: 0, free_cancel_days: 0, late_refund_bps: 0 };

export async function fetchStayTerms(): Promise<StayTerms> {
  const { data, error } = await stayDb.from('stay_settings').select('payments_enabled,commission_bps,free_cancel_days,late_refund_bps').maybeSingle();
  if (error || !data) return NO_DEPOSIT_TERMS;
  return data as StayTerms;
}

/**
 * What the guest pays. Mirrors public.stay_booking_terms: the whole stay is paid
 * in the app before the room is booked (`deposit` is that amount; nothing is
 * left to pay at the property). Propella's commission comes out of it.
 */
export function stayQuote(terms: StayTerms, nightlyPrice: number, nights: number) {
  const total = nightlyPrice * nights;
  if (total <= 0) return { total, deposit: 0, commission: 0, atProperty: 0 };
  const commission = Math.round((total * terms.commission_bps) / 10000);
  return { total, deposit: total, commission, atProperty: 0 };
}

/**
 * What a guest cancelling now gets back. Mirrors public.cancel_stay_booking:
 * before the free-cancellation deadline the whole payment comes back; after
 * it only late_refund_bps of the payment minus Propella's commission does,
 * Propella keeps its commission and the host the remainder. Null when nothing
 * has been paid.
 */
export function guestCancellation(b: Pick<StayBooking, 'payment_status' | 'deposit_amount' | 'commission_amount' | 'check_in'>, terms: StayTerms) {
  if (b.payment_status !== 'paid') return null;
  const fee = Number(b.commission_amount || 0);
  const net = Math.max(0, Number(b.deposit_amount || 0) - fee);
  const early = nightsBetween(todayISO(), b.check_in) >= terms.free_cancel_days;
  if (early) return { early, refund: Number(b.deposit_amount || 0), fee: 0, host: 0 };
  const refund = Math.round((net * terms.late_refund_bps) / 10000);
  return { early, refund, fee, host: net - refund };
}

/**
 * The refund rules for a stay as dates, amounts and percentages, so guests see
 * exactly what comes back before and after paying. Same rule as
 * guestCancellation and public.cancel_stay_booking: cancelling on or before
 * `deadline` (free_cancel_days before check-in) returns the whole payment;
 * later, and until the guest checks in, only late_refund_bps of it minus
 * Propella's fee; once checked in the booking can't be cancelled. If the host
 * cancels the guest gets it all back. Percentages are of what the guest pays.
 * `early` says whether today is still on or before the deadline.
 */
export function refundSchedule(paid: number, fee: number, checkIn: string, terms: StayTerms) {
  const late = Math.round((Math.max(0, paid - fee) * terms.late_refund_bps) / 10000);
  const pct = (n: number) => (paid > 0 ? Math.round((n / paid) * 100) : 0);
  const deadline = addDays(checkIn, -terms.free_cancel_days);
  return {
    paid,
    feePct: terms.commission_bps / 100,
    days: terms.free_cancel_days,
    full: paid,
    fullPct: 100,
    late,
    latePct: pct(late),
    deadline,
    early: todayISO() <= deadline,
  };
}

/** Amount the host receives from the guest's payment, on the check-in day. */
export const hostDepositShare = (b: Pick<StayBooking, 'deposit_amount' | 'commission_amount'>) =>
  Math.max(0, Number(b.deposit_amount || 0) - Number(b.commission_amount || 0));

export type MobileMoneyService = 'MTN' | 'ORANGE';
/** Orange numbers start 655-659 or 69x; everything else defaults to MTN. */
export const guessService = (phone: string): MobileMoneyService => {
  const n = phone.replace(/\D/g, '').replace(/^237/, '');
  return /^(69|65[5-9])/.test(n) ? 'ORANGE' : 'MTN';
};

async function invokeStayPayment(body: Record<string, unknown>) {
  const { data, error } = await stayDb.functions.invoke('stay-payment', { body });
  if (error) {
    const detail = await (error as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.().catch(() => null);
    throw new Error(detail?.error || error.message);
  }
  return data as { status: 'pending' | 'successful' | 'failed' | 'none'; message: string };
}

export const payStayDeposit = (bookingId: string, phone: string, service: MobileMoneyService) =>
  invokeStayPayment({ action: 'collect', bookingId, phone, service });
export const checkStayPayment = (bookingId: string) => invokeStayPayment({ action: 'check', bookingId });

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------
const BOOKING_SELECT =
  '*, property:properties(id,title,location,town,images,owner_id,check_in_time,check_out_time), room_type:stay_room_types(name), room:stay_rooms(label)';

export async function fetchRoomSetup(propertyId: string) {
  const [types, rooms] = await Promise.all([
    stayDb.from('stay_room_types').select('*').eq('property_id', propertyId).order('sort_order').order('created_at'),
    stayDb.from('stay_rooms').select('*').eq('property_id', propertyId).order('label'),
  ]);
  if (types.error) throw types.error;
  if (rooms.error) throw rooms.error;
  return { roomTypes: (types.data || []) as StayRoomType[], rooms: (rooms.data || []) as StayRoom[] };
}

export async function fetchAvailability(propertyId: string, checkIn: string, checkOut: string) {
  const { data, error } = await stayDb.rpc('stay_availability', {
    p_property: propertyId,
    p_check_in: checkIn,
    p_check_out: checkOut,
  });
  if (error) throw error;
  return (data || []) as RoomAvailability[];
}

/** Bookings and blocks touching [from, to) for one property (host view). */
export async function fetchPropertyCalendar(propertyId: string, from: string, to: string) {
  const { data, error } = await stayDb
    .from('stay_bookings')
    .select('*, guest:profiles!stay_bookings_guest_id_fkey(id,full_name,avatar_url,phone), room_type:stay_room_types(name), room:stay_rooms(label)')
    .eq('property_id', propertyId)
    .in('status', ['pending', 'confirmed'])
    .lt('check_in', to)
    .gt('check_out', from);
  if (error) throw error;
  return ((data || []) as StayBooking[]).filter(isHolding);
}

/** Guest bookings across all of a host's stays. */
export async function fetchHostBookings(propertyIds: string[]) {
  if (!propertyIds.length) return [] as StayBooking[];
  const { data, error } = await stayDb
    .from('stay_bookings')
    .select(`${BOOKING_SELECT}, guest:profiles!stay_bookings_guest_id_fkey(id,full_name,avatar_url,phone)`)
    .in('property_id', propertyIds)
    .eq('kind', 'guest')
    .gte('check_out', addDays(todayISO(), -30))
    .order('check_in', { ascending: true })
    .limit(200);
  if (error) throw error;
  return (data || []) as StayBooking[];
}

/** One booking with its property, room type and room, e.g. right after booking it. */
export async function fetchStayBooking(id: string) {
  const { data, error } = await stayDb.from('stay_bookings').select(BOOKING_SELECT).eq('id', id).single();
  if (error) throw error;
  return data as StayBooking;
}

/** Instant booking: holding the room until the deposit is paid. */
export const awaitingDeposit = (b: Pick<StayBooking, 'status' | 'payment_status'>) => b.status === 'confirmed' && b.payment_status === 'due';

export async function fetchMyStays(userId: string) {
  const { data, error } = await stayDb
    .from('stay_bookings')
    .select(BOOKING_SELECT)
    .eq('guest_id', userId)
    .eq('kind', 'guest')
    .order('check_in', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data || []) as StayBooking[];
}

/**
 * The guest's bookings at one stay that are still ahead or under way (not
 * cancelled, not lapsed), soonest first: the stay page shows them with the code.
 */
export async function fetchMyBookingsAt(propertyId: string, userId: string) {
  const { data, error } = await stayDb
    .from('stay_bookings')
    .select(BOOKING_SELECT)
    .eq('property_id', propertyId)
    .eq('guest_id', userId)
    .eq('kind', 'guest')
    .in('status', ['pending', 'confirmed'])
    .gt('check_out', todayISO())
    .order('check_in', { ascending: true })
    .limit(5);
  if (error) throw error;
  return ((data || []) as StayBooking[]).filter((b) => !['expired', 'cancelled'].includes(displayStatus(b)));
}

export async function fetchHostStayProperties(ownerId: string) {
  const { data, error } = await stayDb
    .from('properties')
    .select('id,title,location,town,images,price,status,owner_review_pending,owner_id,category,stay_kind,amenities,check_in_time,check_out_time,availability_confirmed_at,stay_ready')
    .eq('owner_id', ownerId)
    .eq('type', 'stay' as never)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as Array<{
    id: string; title: string; location: string; town: string | null; images: string[] | null; price: number;
    status: string | null; owner_review_pending: boolean; owner_id: string; category: string | null;
    stay_kind: string | null; amenities: string[] | null; check_in_time: string | null; check_out_time: string | null;
    availability_confirmed_at: string | null;
    /** False while the stay has no unit guests can book (stay_layout migration). */
    stay_ready?: boolean;
  }>;
}

/** Rooms held each night from `from` on (for the host's occupancy chart). */
export function occupancyByNight(
  bookings: Pick<StayBooking, 'check_in' | 'check_out' | 'status' | 'expires_at' | 'payment_status' | 'payment_due_at'>[],
  days = 14,
  from = todayISO(),
) {
  const holding = bookings.filter(isHolding);
  return Array.from({ length: days }, (_, i) => {
    const night = addDays(from, i);
    return { night, booked: holding.filter((b) => b.check_in <= night && b.check_out > night).length };
  });
}

/** Value of confirmed guest bookings by check-in month, oldest first ("YYYY-MM"). */
export async function fetchHostMonthlyRevenue(propertyIds: string[], months = 6) {
  const now = new Date();
  const keys = Array.from({ length: months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const totals: Record<string, number> = Object.fromEntries(keys.map((k) => [k, 0]));
  if (propertyIds.length) {
    const { data, error } = await stayDb
      .from('stay_bookings')
      .select('check_in,total_amount,status,payment_status,payment_due_at,expires_at')
      .in('property_id', propertyIds)
      .eq('kind', 'guest')
      .eq('status', 'confirmed')
      .gte('check_in', `${keys[0]}-01`)
      .limit(1000);
    if (error) throw error;
    (data || []).forEach((b: any) => {
      const k = String(b.check_in).slice(0, 7);
      if (k in totals && !depositLapsed(b)) totals[k] += Number(b.total_amount) || 0;
    });
  }
  return keys.map((month) => ({ month, total: totals[month] }));
}

/**
 * Delete a stay the host owns. Refused while a guest still holds a room in it
 * (deleting would silently drop their booking): returns 'has_bookings'.
 */
export async function deleteHostStay(propertyId: string, ownerId: string) {
  const { data, error } = await stayDb
    .from('stay_bookings')
    .select('status,expires_at,payment_status,payment_due_at')
    .eq('property_id', propertyId)
    .eq('kind', 'guest')
    .in('status', ['pending', 'confirmed'])
    .gt('check_out', todayISO());
  if (error) throw error;
  if ((data || []).some((b: any) => isHolding(b))) return 'has_bookings' as const;
  const { error: delError } = await supabase.from('properties').delete().eq('id', propertyId).eq('owner_id', ownerId);
  if (delError) throw delError;
  return 'deleted' as const;
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------
export async function requestStayBooking(input: { roomTypeId: string; checkIn: string; checkOut: string; guests: number; note?: string }) {
  const { data, error } = await stayDb.rpc('request_stay_booking', {
    p_room_type: input.roomTypeId,
    p_check_in: input.checkIn,
    p_check_out: input.checkOut,
    p_guests: input.guests,
    p_note: input.note || '',
  });
  if (error) throw error;
  return data as string;
}

export async function respondStayBooking(bookingId: string, decision: 'confirm' | 'decline', note = '') {
  const { error } = await stayDb.rpc('respond_stay_booking', { p_booking: bookingId, p_decision: decision, p_note: note });
  if (error) throw error;
}

/** Host: confirm the guest has arrived by entering the code they show. */
export async function confirmStayArrival(bookingId: string, code: string) {
  const { error } = await stayDb.rpc('confirm_stay_arrival', { p_booking: bookingId, p_code: code });
  if (error) throw error;
}

export async function cancelStayBooking(bookingId: string, note = '') {
  const { error } = await stayDb.rpc('cancel_stay_booking', { p_booking: bookingId, p_note: note });
  if (error) throw error;
}

export async function setRoomAvailability(input: { roomId: string; from: string; to: string; available: boolean; reason?: BlockReason; note?: string }) {
  const { data, error } = await stayDb.rpc('set_stay_room_availability', {
    p_room: input.roomId,
    p_from: input.from,
    p_to: input.to,
    p_available: input.available,
    p_reason: input.reason || 'offline_booking',
    p_note: input.note || '',
  });
  if (error) throw error;
  return data as number;
}

/** Photos per room type; matches stay_room_types_images_max. */
export const MAX_ROOM_PHOTOS = 6;

export async function saveRoomType(propertyId: string, input: Partial<StayRoomType> & { name: string; nightly_price: number; max_guests: number }) {
  const row = {
    property_id: propertyId,
    name: input.name.trim(),
    description: (input.description || '').trim(),
    nightly_price: Math.round(input.nightly_price),
    max_guests: input.max_guests,
    beds: (input.beds || '').trim(),
    amenities: input.amenities || [],
    sort_order: input.sort_order ?? 0,
    active: input.active ?? true,
    ...(input.unit_kind ? { unit_kind: input.unit_kind } : {}),
    // Only sent when photos were touched, so saving works before the column exists.
    ...(input.images !== undefined ? { images: input.images.slice(0, MAX_ROOM_PHOTOS) } : {}),
  };
  const query = input.id
    ? stayDb.from('stay_room_types').update(row).eq('id', input.id).select().single()
    : stayDb.from('stay_room_types').insert(row).select().single();
  const { data, error } = await query;
  if (error) throw error;
  return data as StayRoomType;
}

/** Room types with booking history are archived instead of deleted. */
export async function removeRoomType(id: string) {
  const { count } = await stayDb.from('stay_bookings').select('id', { count: 'exact', head: true }).eq('room_type_id', id).eq('kind', 'guest');
  if (count && count > 0) {
    const { error } = await stayDb.from('stay_room_types').update({ active: false }).eq('id', id);
    if (error) throw error;
    await stayDb.from('stay_rooms').update({ active: false }).eq('room_type_id', id);
    return 'archived' as const;
  }
  const { error } = await stayDb.from('stay_room_types').delete().eq('id', id);
  if (error) throw error;
  return 'deleted' as const;
}

export async function addRooms(propertyId: string, roomTypeId: string, labels: string[]) {
  const rows = labels.map((label) => ({ property_id: propertyId, room_type_id: roomTypeId, label: label.trim() })).filter((r) => r.label);
  if (!rows.length) return [] as StayRoom[];
  const { data, error } = await stayDb.from('stay_rooms').insert(rows).select();
  if (error) throw error;
  return (data || []) as StayRoom[];
}

export async function removeRoom(id: string) {
  const { count } = await stayDb.from('stay_bookings').select('id', { count: 'exact', head: true }).eq('room_id', id).eq('kind', 'guest');
  if (count && count > 0) {
    const { error } = await stayDb.from('stay_rooms').update({ active: false }).eq('id', id);
    if (error) throw error;
    return 'archived' as const;
  }
  const { error } = await stayDb.from('stay_rooms').delete().eq('id', id);
  if (error) throw error;
  return 'deleted' as const;
}

/** Rename one room. Labels are unique per property (stay_rooms_property_id_label_key). */
export async function renameRoom(id: string, label: string) {
  const { data, error } = await stayDb.from('stay_rooms').update({ label: label.trim() }).eq('id', id).select('id');
  if (error) throw error;
  // RLS blocks silently: no error, no row. Surface it instead of pretending it saved.
  if (!data || data.length === 0) throw new Error('Room not found or not yours to change.');
}

/** Suggest the next labels, e.g. after "101, 102" comes "103". */
export function suggestRoomLabels(existing: string[], count: number) {
  const numbers = existing.map((l) => Number(l)).filter((n) => Number.isFinite(n) && n > 0);
  let next = numbers.length ? Math.max(...numbers) + 1 : 1;
  const taken = new Set(existing);
  const out: string[] = [];
  while (out.length < count) {
    const label = String(next++);
    if (!taken.has(label)) out.push(label);
  }
  return out;
}
