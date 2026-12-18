import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { PropertyData } from '@/components/PropertyCard';
import { captureException, addBreadcrumb } from '@/lib/sentry';
import { useBlockedUserIds } from '@/hooks/useModeration';
import { propertyVisibilityFilter } from '@/lib/propertyVisibility';

interface FilterOptions {
  category?: string[];
  type?: 'rent' | 'sale' | 'stay';
  status?: 'available' | 'reserved' | 'sold';
  limit?: number;
}

export function useProperties(userId: string) {
  const [properties, setProperties] = useState<PropertyData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProperties = useCallback(async () => {
    if (!userId) return;

    setLoading(true);
    setError(null);

    try {
      const { data, error } = await supabase
        .from('properties')
        .select(`
          id,
          title,
          description,
          price,
          location,
          town,
          availability_confirmed_at,
          type,
          property_type,
          category,
          bedrooms,
          bathrooms,
          area,
          amenities,
          images,
          owner_review_pending,
          status,
          reserved_by,
          reservation_fee,
          rent_period,
          advance_months_min,
          advance_months_max,
          owner_id,
          created_at,
          profiles:owner_id (
            id,
            full_name,
            avatar_url,
            email,
            role,
            is_verified_agent
          )
        `)
        .eq('owner_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Fetch active reservations for these properties to derive reserved state
      const propertyIds = (data || []).map((p: any) => p.id);
      let reservedPropertyIdSet = new Set<string>();
      if (propertyIds.length > 0) {
        const { data: reservationsData, error: reservationsError } = await supabase
          .from('reservations')
          .select('property_id')
          .in('status', ['confirmed', 'pending'])
          .in('property_id', propertyIds);
        if (reservationsError) throw reservationsError;
        reservedPropertyIdSet = new Set((reservationsData || []).map((r: any) => r.property_id));
      }

      const transformedProperties: PropertyData[] = data.map((property: any) => ({
        owner_review_pending: property.owner_review_pending,
        id: property.id,
        title: property.title,
        description: property.description || undefined,
        price: property.price,
        location: property.location,
        town: property.town || undefined,
        availability_confirmed_at: property.availability_confirmed_at ?? undefined,
        type: property.type as 'rent' | 'sale' | 'stay',
        property_type: property.property_type || undefined,
        category: property.category as 'budget' | 'standard' | 'premium' | 'luxury',
        bedrooms: property.bedrooms || undefined,
        bathrooms: property.bathrooms || undefined,
        area: property.area || undefined,
        amenities: property.amenities || [],
        image: property.images?.[0] || 'https://via.placeholder.com/400x300?text=No+Image',
        images: property.images || [],
        // Determine status: prioritize database status, but also check for active reservations
        // If property is already marked as reserved/sold in DB, use that
        // Otherwise, if there's an active reservation, mark as reserved
        reserved_by: property.reserved_by ?? undefined,
        status: property.status === 'reserved' || property.status === 'sold'
          ? property.status
          : (reservedPropertyIdSet.has(property.id) ? 'reserved' : (property.status || 'available')),
        reservationFee: property.reservation_fee || undefined,
        rent_period: property.rent_period as 'monthly' | 'yearly' | null | undefined,
        advance_months_min: property.advance_months_min || undefined,
        advance_months_max: property.advance_months_max || undefined,
        isVerified: !!property.profiles?.is_verified_agent,
        owner_id: property.owner_id,
        owner: property.profiles ? {
          id: property.profiles.id,
          full_name: property.profiles.full_name || undefined,
          avatar_url: property.profiles.avatar_url || undefined,
          email: property.profiles.email || undefined,
          role: property.profiles.role || undefined,
        } : undefined,
      }));

      setProperties(transformedProperties);
    } catch (err: any) {
      setError(err.message);
      captureException(err, {
        context: 'useProperties.fetchProperties',
        userId
      });
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const deleteProperty = async (propertyId: string) => {
    try {
      addBreadcrumb({
        category: 'property',
        message: 'Deleting property',
        level: 'info',
        data: { propertyId, userId }
      });

      const { error } = await supabase
        .from('properties')
        .delete()
        .eq('id', propertyId)
        .eq('owner_id', userId); // Ensure user can only delete their own properties

      if (error) throw error;

      // Remove from local state
      setProperties(prev => prev.filter(p => p.id !== propertyId));

      addBreadcrumb({
        category: 'property',
        message: 'Property deleted successfully',
        level: 'info',
        data: { propertyId }
      });

      return true;
    } catch (err: any) {
      const isReferencedProperty = err?.code === '23503' && String(err?.message || '').includes('transactions_property_id_fkey');
      const errorMessage = isReferencedProperty
        ? 'This property has payment history and cannot be deleted. Please archive it instead.'
        : (err?.message || 'Failed to delete property');

      setError(errorMessage);

      if (!isReferencedProperty) {
        captureException(err, {
          context: 'useProperties.deleteProperty',
          propertyId,
          userId
        });
      }
      return false;
    }
  };

  const refetch = () => {
    fetchProperties();
  };

  useEffect(() => {
    fetchProperties();
  }, [fetchProperties]);

  return { properties, loading, error, deleteProperty, refetch };
}

export function useAllPropertiesBase(filters?: FilterOptions) {
  const [properties, setProperties] = useState<PropertyData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Extract individual values to use as dependencies
  const category = filters?.category;
  const type = filters?.type;
  const status = filters?.status;
  const limit = filters?.limit;

  // Create stable string representation of category array
  const categoryString = useMemo(() =>
    category ? JSON.stringify([...category].sort()) : '',
    [category]
  );

  // Create a cache key for memoization
  const cacheKey = useMemo(() => {
    return JSON.stringify({
      category: categoryString,
      type,
      status,
      limit
    });
  }, [categoryString, type, status, limit]);

  const fetchAllProperties = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      let query = supabase
        .from('properties')
        .select(`
          id,
          title,
          description,
          price,
          location,
          town,
          availability_confirmed_at,
          type,
          property_type,
          category,
          bedrooms,
          bathrooms,
          area,
          amenities,
          images,
          status,
          reserved_by,
          reservation_fee,
          rent_period,
          advance_months_min,
          advance_months_max,
          owner_id,
          created_at,
          profiles:owner_id (
            id,
            full_name,
            avatar_url,
            email,
            role,
            is_verified_agent
          )
        `)
        .order('created_at', { ascending: false });

      // Apply filters using the individual values
      if (category && category.length > 0) {
        query = query.in('category', category);
      }
      // Stays live on their own side of the app (Home → Stays).
      query = type ? query.eq('type', type) : query.neq('type', 'stay');
      // Guests only see stays that have something to book.
      if (type === 'stay') query = query.eq('stay_ready' as never, true as never);
      if (status) {
        query = query.eq('status', status);
      } else {
        // Available listings, plus any listing the viewer has booked themselves.
        query = query.or(await propertyVisibilityFilter());
      }
      if (limit) {
        query = query.limit(limit);
      }

      const { data, error } = await query;

      if (error) throw error;

      const transformedProperties: PropertyData[] = data.map((property: any) => ({
        id: property.id,
        title: property.title,
        description: property.description || undefined,
        price: property.price,
        location: property.location,
        town: property.town || undefined,
        availability_confirmed_at: property.availability_confirmed_at ?? undefined,
        type: property.type as 'rent' | 'sale' | 'stay',
        property_type: property.property_type || undefined,
        category: property.category as 'budget' | 'standard' | 'premium' | 'luxury',
        bedrooms: property.bedrooms || undefined,
        bathrooms: property.bathrooms || undefined,
        area: property.area || undefined,
        amenities: property.amenities || [],
        image: property.images?.[0] || 'https://via.placeholder.com/400x300?text=No+Image',
        images: property.images || [],
        status: property.status || undefined,
        reserved_by: property.reserved_by ?? undefined,
        reservationFee: property.reservation_fee || undefined,
        rent_period: property.rent_period as 'monthly' | 'yearly' | null | undefined,
        advance_months_min: property.advance_months_min || undefined,
        advance_months_max: property.advance_months_max || undefined,
        isVerified: !!property.profiles?.is_verified_agent,
        owner_id: property.owner_id,
        owner: property.profiles ? {
          id: property.profiles.id,
          full_name: property.profiles.full_name || undefined,
          avatar_url: property.profiles.avatar_url || undefined,
          email: property.profiles.email || undefined,
          role: property.profiles.role || undefined,
        } : undefined,
      }));

      setProperties(transformedProperties);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [cacheKey]);

  useEffect(() => {
    fetchAllProperties();
  }, [fetchAllProperties]);

  return { properties, loading, error, refetch: fetchAllProperties };
}

export function useAllProperties(filters?: FilterOptions) {
  const base = useAllPropertiesBase(filters);
  const { blockedIds } = useBlockedUserIds();
  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);
  const visibleProperties = useMemo(
    () => base.properties.filter((p) => !blockedSet.has((p as any).owner_id)),
    [base.properties, blockedSet],
  );
  return { ...base, properties: visibleProperties };
}

export function useProperty(propertyId: string) {
  const [property, setProperty] = useState<PropertyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastFetched, setLastFetched] = useState<number>(0);

  const fetchProperty = useCallback(async () => {
    if (!propertyId) return;

    // Cache for 30 seconds to prevent unnecessary refetches
    const now = Date.now();
    if (property && (now - lastFetched) < 30000) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Optimize query by selecting only essential fields first
      const { data, error } = await supabase
        .from('properties')
        .select(`
          id,
          title,
          description,
          price,
          location,
          town,
          availability_confirmed_at,
          type,
          category,
          bedrooms,
          bathrooms,
          kitchen,
          area,
          property_type,
          latitude,
          longitude,
          verification_status,
          amenities,
          images,
          status,
          reserved_by,
          reservation_fee,
          rent_period,
          land_title,
          advance_months_min,
          advance_months_max,
          stay_kind,
          check_in_time,
          check_out_time,
          owner_id,
          created_at,
          profiles!properties_owner_id_fkey!inner (
            id,
            full_name,
            avatar_url,
            email,
            phone,
            role,
            is_verified_agent
          )
        `)
        .eq('id', propertyId)
        .single();

      if (error) throw error;

      const transformedProperty: PropertyData = {
        id: data.id,
        title: data.title,
        description: data.description || undefined,
        price: data.price,
        location: data.location,
        town: data.town || undefined,
        availability_confirmed_at: data.availability_confirmed_at ?? undefined,
        type: data.type as 'rent' | 'sale' | 'stay',
        category: data.category as 'budget' | 'standard' | 'premium' | 'luxury',
        bedrooms: data.bedrooms || undefined,
        bathrooms: data.bathrooms || undefined,
        area: data.area || undefined,
        kitchen: data.kitchen || undefined,
        property_type: data.property_type || undefined,
        latitude: data.latitude ?? undefined,
        longitude: data.longitude ?? undefined,
        listingVerified: data.verification_status === 'approved',
        amenities: data.amenities || [],
        image: data.images?.[0] || 'https://via.placeholder.com/400x300?text=No+Image',
        images: data.images || [], // Only use images array
        status: data.status || undefined,
        reservationFee: data.reservation_fee || undefined,
        rent_period: data.rent_period as 'monthly' | 'yearly' | null | undefined,
        land_title: data.land_title ?? null,
        advance_months_min: data.advance_months_min || undefined,
        advance_months_max: data.advance_months_max || undefined,
        stay_kind: data.stay_kind ?? null,
        check_in_time: data.check_in_time ?? null,
        check_out_time: data.check_out_time ?? null,
        isVerified: !!data.profiles?.is_verified_agent,
        owner_id: data.owner_id, // Add owner_id for owner check
        owner: data.profiles ? {
          id: data.profiles.id,
          full_name: data.profiles.full_name || undefined,
          avatar_url: data.profiles.avatar_url || undefined,
          email: data.profiles.email || undefined,
          phone: data.profiles.phone || undefined,
          role: data.profiles.role || undefined,
          is_verified_agent: !!data.profiles.is_verified_agent,
        } : undefined,
      };

      setProperty(transformedProperty);
      setLastFetched(now);
    } catch (err: any) {
      setError(err.message);
      captureException(err, {
        context: 'useProperty.fetchProperty',
        propertyId
      });
    } finally {
      setLoading(false);
    }
  }, [propertyId, property, lastFetched]);

  useEffect(() => {
    fetchProperty();
  }, [fetchProperty]);

  return { property, loading, error, refetch: fetchProperty };
}

export function useSimilarProperties(
  currentPropertyId: string,
  category?: string,
  type?: 'rent' | 'sale' | 'stay',
  limit: number = 3,
  town?: string
) {
  const [properties, setProperties] = useState<PropertyData[]>([]);
  const [loading, setLoading] = useState(false); // Start as false since this is secondary data
  const [error, setError] = useState<string | null>(null);
  const lastFetchedRef = useRef<number>(0);
  // What the cache holds: a new listing, type or town must refetch, not reuse it.
  const lastKeyRef = useRef<string>('');

  const fetchSimilarProperties = useCallback(async () => {
    // Check if we have all required parameters before fetching
    if (!currentPropertyId || !type || (type !== 'stay' && !category)) {
      setProperties([]);
      return;
    }

    // Cache for 60 seconds, per listing/type/town.
    const now = Date.now();
    const key = `${currentPropertyId}|${type}|${category ?? ''}|${town ?? ''}`;
    if (key === lastKeyRef.current && properties.length > 0 && (now - lastFetchedRef.current) < 60000) {
      return;
    }
    if (key !== lastKeyRef.current) setProperties([]);

    setLoading(true);
    setError(null);

    try {
      // Optimize query by selecting only essential fields and using better indexing
      const visibility = await propertyVisibilityFilter();
      // Stays have no price category; similar stays are other stays, nearest
      // first (same town), then any stay if the town has no others.
      const isStay = type === 'stay';
      const buildQuery = (sameTown: boolean) => {
      let query = supabase
        .from('properties')
        .select(`
          id,
          title,
          price,
          location,
          town,
          availability_confirmed_at,
          type,
          category,
          bedrooms,
          bathrooms,
          area,
          images,
          status,
          reserved_by,
          rent_period,
          advance_months_min,
          advance_months_max,
          owner_id,
          stay_kind,
          profiles!properties_owner_id_fkey!inner (
            id,
            full_name,
            avatar_url,
            role,
            is_verified_agent
          )
        `)
        .neq('id', currentPropertyId) // Exclude current property
        .or(visibility)
        .eq('type', type);
      if (!isStay) query = query.eq('category', category as string);
      if (sameTown && town) query = query.eq('town', town);
      return query.limit(limit).order('created_at', { ascending: false }); // Most recent first
      };

      let { data, error } = await buildQuery(isStay && !!town);
      if (!error && isStay && town && (data?.length ?? 0) === 0) {
        ({ data, error } = await buildQuery(false));
      }

      if (error) throw error;

      const transformedProperties: PropertyData[] = (data ?? []).map((property: any) => ({
        id: property.id,
        title: property.title,
        description: undefined, // Skip description for similar properties to reduce payload
        price: property.price,
        location: property.location,
        town: property.town || undefined,
        availability_confirmed_at: property.availability_confirmed_at ?? undefined,
        type: property.type as 'rent' | 'sale' | 'stay',
        category: property.category as 'budget' | 'standard' | 'premium' | 'luxury',
        bedrooms: property.bedrooms || undefined,
        bathrooms: property.bathrooms || undefined,
        area: property.area || undefined,
        amenities: [], // Skip amenities for similar properties
        image: property.images?.[0] || 'https://via.placeholder.com/400x300?text=No+Image',
        images: property.images || [],
        status: property.status || undefined,
        reserved_by: property.reserved_by ?? undefined,
        reservationFee: undefined, // Skip for similar properties
        rent_period: property.rent_period as 'monthly' | 'yearly' | null | undefined,
        advance_months_min: property.advance_months_min || undefined,
        advance_months_max: property.advance_months_max || undefined,
        isVerified: !!property.profiles?.is_verified_agent,
        owner_id: property.owner_id,
        stay_kind: property.stay_kind ?? undefined,
        owner: property.profiles ? {
          id: property.profiles.id,
          full_name: property.profiles.full_name || undefined,
          avatar_url: property.profiles.avatar_url || undefined,
          email: undefined, // Skip email for similar properties
          role: property.profiles.role || undefined,
        } : undefined,
      }));

      setProperties(transformedProperties);
      lastFetchedRef.current = now;
      lastKeyRef.current = key;
    } catch (err: any) {
      setError(err.message);
      captureException(err, {
        context: 'useSimilarProperties.fetchSimilarProperties',
        currentPropertyId,
        category,
        type
      });
    } finally {
      setLoading(false);
    }
  }, [currentPropertyId, category, type, limit, town]);

  // Always call useEffect, but check conditions inside
  useEffect(() => {
    fetchSimilarProperties();
  }, [fetchSimilarProperties]);

  return { properties, loading, error, refetch: fetchSimilarProperties };
}

/**
 * Home listings for one side of the app: rent & sale (`properties`, the
 * default) or nightly stays (`stays`). The two never mix.
 */
/** Last home result per market, kept across remounts (module scope). */
const homeCache: Partial<Record<'properties' | 'stays', { featured: PropertyData[]; recent: PropertyData[]; timestamp: number }>> = {};

export function useHomeProperties(market: 'properties' | 'stays' = 'properties') {
  // Start from the last result for this market, so switching Properties <-> Stays (which
  // remounts the page) shows listings, and the feed, straight away instead of the grid.
  const cached = homeCache[market];
  const [featuredProperties, setFeaturedProperties] = useState<PropertyData[]>(cached?.featured || []);
  const [recentProperties, setRecentProperties] = useState<PropertyData[]>(cached?.recent || []);
  const { blockedIds } = useBlockedUserIds();
  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState<string | null>(null);
  const CACHE_DURATION = 2 * 60 * 1000; // 2 minutes

  const fetchHomeProperties = useCallback(async (forceRefresh = false) => {
    const hit = homeCache[market];
    if (!forceRefresh && hit && Date.now() - hit.timestamp < CACHE_DURATION) {
      setFeaturedProperties(hit.featured);
      setRecentProperties(hit.recent);
      setLoading(false);
      return;
    }

    // With listings already on screen, refresh quietly behind them.
    if (!hit) setLoading(true);
    setError(null);

    try {
      // OPTIMIZATION: Use separate queries for better performance
      // Available listings, plus any listing this viewer has booked.
      const visibility = await propertyVisibilityFilter();

      // Query 1: Featured properties (premium/luxury) - limit to 5
      const featuredQuery = supabase
        .from('properties')
        .select(`
          id,
          title,
          description,
          price,
          location,
          town,
          availability_confirmed_at,
          type,
          property_type,
          category,
          bedrooms,
          bathrooms,
          area,
          amenities,
          images,
          status,
          reserved_by,
          reservation_fee,
          rent_period,
          advance_months_min,
          advance_months_max,
          owner_id,
          created_at,
          stay_kind,
          profiles:owner_id (
            id,
            full_name,
            avatar_url,
            email,
            role,
            is_verified_agent
          )
        `)
        .or(visibility)
        .in('category', ['premium', 'luxury'])
        .filter('type', market === 'stays' ? 'eq' : 'neq', 'stay')
        .filter('stay_ready', 'in', market === 'stays' ? '(true)' : '(true,false)')
        .order('created_at', { ascending: false })
        .limit(5);

      // Query 2: Recent properties - limit to 10
      const recentQuery = supabase
        .from('properties')
        .select(`
          id,
          title,
          description,
          price,
          location,
          town,
          availability_confirmed_at,
          type,
          property_type,
          category,
          bedrooms,
          bathrooms,
          area,
          amenities,
          images,
          status,
          reserved_by,
          reservation_fee,
          rent_period,
          advance_months_min,
          advance_months_max,
          owner_id,
          created_at,
          stay_kind,
          profiles:owner_id (
            id,
            full_name,
            avatar_url,
            email,
            role,
            is_verified_agent
          )
        `)
        .or(visibility)
        .filter('type', market === 'stays' ? 'eq' : 'neq', 'stay')
        .filter('stay_ready', 'in', market === 'stays' ? '(true)' : '(true,false)')
        .order('created_at', { ascending: false })
        .limit(market === 'stays' ? 40 : 10);

      // Execute both queries in parallel
      const [featuredResult, recentResult] = await Promise.all([
        featuredQuery,
        recentQuery
      ]);

      if (featuredResult.error) {
        throw featuredResult.error;
      }

      if (recentResult.error) {
        throw recentResult.error;
      }

      // Transform featured properties
      const transformedFeatured: PropertyData[] = (featuredResult.data || []).map((property: any) => ({
        id: property.id,
        title: property.title,
        description: property.description || undefined,
        price: property.price,
        location: property.location,
        town: property.town || undefined,
        availability_confirmed_at: property.availability_confirmed_at ?? undefined,
        type: property.type as 'rent' | 'sale' | 'stay',
        property_type: property.property_type || undefined,
        category: property.category as 'budget' | 'standard' | 'premium' | 'luxury',
        bedrooms: property.bedrooms || undefined,
        bathrooms: property.bathrooms || undefined,
        area: property.area || undefined,
        amenities: property.amenities || [],
        image: property.images?.[0] || 'https://via.placeholder.com/400x300?text=No+Image',
        images: property.images || [],
        status: property.status || undefined,
        reserved_by: property.reserved_by ?? undefined,
        reservationFee: property.reservation_fee || undefined,
        rent_period: property.rent_period as 'monthly' | 'yearly' | null | undefined,
        advance_months_min: property.advance_months_min || undefined,
        advance_months_max: property.advance_months_max || undefined,
        isVerified: !!property.profiles?.is_verified_agent,
        owner_id: property.owner_id,
        stay_kind: property.stay_kind ?? undefined,
        owner: property.profiles ? {
          id: property.profiles.id,
          full_name: property.profiles.full_name || undefined,
          avatar_url: property.profiles.avatar_url || undefined,
          email: property.profiles.email || undefined,
          role: property.profiles.role || undefined,
        } : undefined,
      }));

      // Transform recent properties
      const transformedRecent: PropertyData[] = (recentResult.data || []).map((property: any) => ({
        id: property.id,
        title: property.title,
        description: property.description || undefined,
        price: property.price,
        location: property.location,
        town: property.town || undefined,
        availability_confirmed_at: property.availability_confirmed_at ?? undefined,
        type: property.type as 'rent' | 'sale' | 'stay',
        property_type: property.property_type || undefined,
        category: property.category as 'budget' | 'standard' | 'premium' | 'luxury',
        bedrooms: property.bedrooms || undefined,
        bathrooms: property.bathrooms || undefined,
        area: property.area || undefined,
        amenities: property.amenities || [],
        image: property.images?.[0] || 'https://via.placeholder.com/400x300?text=No+Image',
        images: property.images || [],
        status: property.status || undefined,
        reserved_by: property.reserved_by ?? undefined,
        reservationFee: property.reservation_fee || undefined,
        rent_period: property.rent_period as 'monthly' | 'yearly' | null | undefined,
        advance_months_min: property.advance_months_min || undefined,
        advance_months_max: property.advance_months_max || undefined,
        isVerified: !!property.profiles?.is_verified_agent,
        owner_id: property.owner_id,
        stay_kind: property.stay_kind ?? undefined,
        owner: property.profiles ? {
          id: property.profiles.id,
          full_name: property.profiles.full_name || undefined,
          avatar_url: property.profiles.avatar_url || undefined,
          email: property.profiles.email || undefined,
          role: property.profiles.role || undefined,
        } : undefined,
      }));

      homeCache[market] = { featured: transformedFeatured, recent: transformedRecent, timestamp: Date.now() };

      setFeaturedProperties(transformedFeatured);
      setRecentProperties(transformedRecent);
    } catch (err: any) {
      console.error('❌ Error in fetchHomeProperties:', err);
      setError(err.message || 'Failed to load properties');
      captureException(err, {
        context: 'useHomeProperties.fetchHomeProperties'
      });
    } finally {
      setLoading(false);
    }
  }, [market]);

  useEffect(() => {
    fetchHomeProperties();
  }, [fetchHomeProperties]);

  const visibleFeatured = useMemo(
    () => featuredProperties.filter((p) => !blockedSet.has((p as any).owner_id)),
    [featuredProperties, blockedSet],
  );
  const visibleRecent = useMemo(
    () => recentProperties.filter((p) => !blockedSet.has((p as any).owner_id)),
    [recentProperties, blockedSet],
  );

  return {
    featuredProperties: visibleFeatured,
    recentProperties: visibleRecent,
    loading,
    error,
    refetch: () => fetchHomeProperties(true)
  };
}
