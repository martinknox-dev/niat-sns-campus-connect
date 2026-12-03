import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

interface ClubOccupancyEntry {
  clubId: string;
  clubName: string;
  role: string;
}

interface ClubOccupancyInputClub {
  id: string;
  name: string;
  president_id: string | null;
  vice_president_id: string | null;
}

interface ClubOccupancyInputMembership {
  club_id: string;
  user_id: string;
  role: string;
}

export function buildClubOccupancyMap(
  clubs: ClubOccupancyInputClub[],
  memberships: ClubOccupancyInputMembership[]
): {
  occupiedMap: Record<string, ClubOccupancyEntry>;
  countMap: Map<string, number>;
} {
  const clubNameById = new Map<string, string>();
  const occupiedMap: Record<string, ClubOccupancyEntry> = {};
  const countMap = new Map<string, number>();

  for (const club of clubs) {
    clubNameById.set(club.id, club.name);
    if (club.president_id) {
      occupiedMap[club.president_id] = {
        clubId: club.id,
        clubName: club.name,
        role: 'president',
      };
    }
    if (club.vice_president_id) {
      occupiedMap[club.vice_president_id] = {
        clubId: club.id,
        clubName: club.name,
        role: 'vice_president',
      };
    }
  }

  for (const membership of memberships) {
    countMap.set(membership.club_id, (countMap.get(membership.club_id) || 0) + 1);
    if (!occupiedMap[membership.user_id]) {
      occupiedMap[membership.user_id] = {
        clubId: membership.club_id,
        clubName: clubNameById.get(membership.club_id) || 'Another Club',
        role: membership.role || 'member',
      };
    }
  }

  return { occupiedMap, countMap };
}

export async function fetchClubOccupancyMap(
  supabase: SupabaseClient<Database>,
  prefetchedClubs?: ClubOccupancyInputClub[]
): Promise<{
  occupiedMap: Record<string, ClubOccupancyEntry>;
  countMap: Map<string, number>;
  clubs: ClubOccupancyInputClub[];
  memberships: ClubOccupancyInputMembership[];
}> {
  const [clubsRes, membershipsRes] = await Promise.all([
    prefetchedClubs
      ? Promise.resolve({ data: prefetchedClubs, error: null })
      : supabase
          .from('clubs')
          .select('id, name, president_id, vice_president_id'),
    supabase.from('club_memberships').select('club_id, user_id, role'),
  ]);

  const clubs = clubsRes.data || [];
  const memberships = (membershipsRes.data || []) as ClubOccupancyInputMembership[];
  const { occupiedMap, countMap } = buildClubOccupancyMap(clubs, memberships);

  return { occupiedMap, countMap, clubs, memberships };
}
