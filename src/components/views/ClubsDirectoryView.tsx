'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  Crown,
  Award,
  UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { registerCacheReset } from '@/lib/cacheRegistry';
import { useAuth } from '@/context/AuthContext';
import { ClubsGridSkeleton } from '@/components/skeletons/CampusSkeletons';
import { ClubMembersDialog } from '@/components/modals/ClubMembersDialog';
import { PageHeaderCard } from '@/components/shared/PageHeaderCard';
import { FilterToolbar } from '@/components/shared/FilterToolbar';
import { FacetSelect } from '@/components/shared/FacetSelect';
import { EmptyState } from '@/components/shared/EmptyState';
import { getInitials } from '@/lib/utils';
import { extractDistinctOptions } from '@/lib/filterUtils';
import { SortDropdown, SortOption } from '@/components/ui/sort-dropdown';
import type { Club } from '@/types/database.types';

export type ClubDirectorySortOption = 'name-asc' | 'name-desc' | 'newest' | 'oldest';

const CLUB_DIRECTORY_SORT_OPTIONS: SortOption<ClubDirectorySortOption>[] = [
  { value: 'name-asc', label: 'Name: A–Z' },
  { value: 'name-desc', label: 'Name: Z–A' },
  { value: 'newest', label: 'Created: Newest First' },
  { value: 'oldest', label: 'Created: Oldest First' },
];

interface ClubWithLeadership extends Club {
  president_name?: string | null;
  vice_president_name?: string | null;
  member_count?: number;
}

let clubsMemoryCache: ClubWithLeadership[] | null = null;

export function clearClubsMemoryCache() {
  clubsMemoryCache = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('campus-clubs-changed'));
  }
}

registerCacheReset(clearClubsMemoryCache);

export function ClubsDirectoryView() {
  const [supabase] = useState(() => createClient());
  const { isDeveloper, isFaculty, canManageClub, hasPermission } = useAuth();
  const [clubs, setClubs] = useState<ClubWithLeadership[]>(() => clubsMemoryCache || []);
  const [isLoading, setIsLoading] = useState(() => !clubsMemoryCache);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<ClubDirectorySortOption>('name-asc');
  const [tagFilter, setTagFilter] = useState('all');
  const [leadershipFilter, setLeadershipFilter] = useState('all');
  const [activeClubIdForMembers, setActiveClubIdForMembers] = useState<string | null>(null);
  const activeClubForMembers = useMemo(
    () => (activeClubIdForMembers ? clubs.find((c) => c.id === activeClubIdForMembers) || null : null),
    [clubs, activeClubIdForMembers]
  );

  const fetchClubs = useCallback(async () => {
    if (!clubsMemoryCache) {
      setIsLoading(true);
    }
    try {
      const { data: clubsData, error } = await supabase
        .from('clubs')
        .select('*, club_memberships(count)')
        .order('name', { ascending: true });

      if (!error && clubsData) {
        const leaderIds = Array.from(
          new Set(
            clubsData
              .flatMap((c) => [c.president_id, c.vice_president_id])
              .filter((id): id is string => Boolean(id))
          )
        );

        const { data: profiles } =
          leaderIds.length > 0
            ? await supabase
                .from('public_profile_directory')
                .select('id, full_name')
                .in('id', leaderIds)
            : { data: [] as Array<{ id: string | null; full_name: string | null }> };

        const profileMap = new Map(
          (profiles || [])
            .filter((p): p is { id: string; full_name: string | null } => Boolean(p.id))
            .map((p) => [p.id, p.full_name])
        );

        const enriched = clubsData.map((club) => {
          const membershipsRel = (club as { club_memberships?: Array<{ count?: number }> })
            .club_memberships;
          const memberCount = Array.isArray(membershipsRel)
            ? membershipsRel[0]?.count ?? 0
            : 0;
          return {
            ...club,
            president_name: club.president_id ? profileMap.get(club.president_id) : null,
            vice_president_name: club.vice_president_id ? profileMap.get(club.vice_president_id) : null,
            member_count: memberCount,
          };
        });
        clubsMemoryCache = enriched;
        setClubs(enriched);
      }
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void fetchClubs();

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        clubsMemoryCache = null;
        void fetchClubs();
      }, 350);
    };

    const channel = supabase
      .channel('realtime:clubs_directory_sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clubs' }, scheduleRefresh)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'club_memberships' },
        scheduleRefresh
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, scheduleRefresh)
      .subscribe();

    const handleClubsChanged = () => {
      void fetchClubs();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('campus-clubs-changed', handleClubsChanged);
    }

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
      if (typeof window !== 'undefined') {
        window.removeEventListener('campus-clubs-changed', handleClubsChanged);
      }
    };
  }, [fetchClubs, supabase]);

  const tagOptions = extractDistinctOptions(clubs.map((c) => c.tag)).map((tag) => ({
    value: tag,
    label: tag,
  }));

  const leadershipOptions = (() => {
    const hasBoth = clubs.some((c) => Boolean(c.president_id && c.vice_president_id));
    const hasPartial = clubs.some((c) => !c.president_id || !c.vice_president_id);
    const opts: Array<{ value: string; label: string }> = [];
    if (hasBoth) opts.push({ value: 'complete', label: 'Full Leadership' });
    if (hasPartial) opts.push({ value: 'open_roles', label: 'Open Officer Slots' });
    return opts;
  })();

  const filtered = clubs
    .filter((club) => {
      if (tagFilter !== 'all' && (club.tag || '') !== tagFilter) return false;
      if (leadershipFilter === 'complete' && (!club.president_id || !club.vice_president_id)) {
        return false;
      }
      if (leadershipFilter === 'open_roles' && club.president_id && club.vice_president_id) {
        return false;
      }

      const query = searchTerm.toLowerCase();
      const matchesName = club.name.toLowerCase().includes(query);
      const matchesSlug = (club.slug || '').toLowerCase().includes(query);
      const matchesDesc = (club.description || '').toLowerCase().includes(query);
      const matchesPresident = (club.president_name || '').toLowerCase().includes(query);
      const matchesVicePresident = (club.vice_president_name || '').toLowerCase().includes(query);

      return matchesName || matchesSlug || matchesDesc || matchesPresident || matchesVicePresident;
    })
    .sort((a, b) => {
      switch (sortOption) {
        case 'name-asc':
          return a.name.localeCompare(b.name);
        case 'name-desc':
          return b.name.localeCompare(a.name);
        case 'newest': {
          const timeA = new Date(a.created_at).getTime();
          const timeB = new Date(b.created_at).getTime();
          return timeB - timeA;
        }
        case 'oldest': {
          const timeA = new Date(a.created_at).getTime();
          const timeB = new Date(b.created_at).getTime();
          return timeA - timeB;
        }
        default:
          return 0;
      }
    });

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
      {/* Top Header */}
      <PageHeaderCard
        icon={<Users className="w-5 h-5" />}
        title="Clubs Directory"
        description="Browse campus clubs and their leaders."
        actions={
          <span className="font-mono text-xs px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
            {filtered.length} Registered Clubs
          </span>
        }
      />

      {/* Search Input & Sort */}
      <FilterToolbar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search club name, slug, president, vice president..."
        searchMaxWidthClass="max-w-lg"
        className="justify-start"
      >
        <FacetSelect
          label="Category"
          value={tagFilter}
          onChange={setTagFilter}
          options={tagOptions}
          allLabel="All Categories"
        />
        <FacetSelect
          label="Leadership"
          value={leadershipFilter}
          onChange={setLeadershipFilter}
          options={leadershipOptions}
          allLabel="All Clubs"
        />
        <SortDropdown
          options={CLUB_DIRECTORY_SORT_OPTIONS}
          value={sortOption}
          onChange={setSortOption}
        />
      </FilterToolbar>

      {/* Clubs Grid */}
      {isLoading ? (
        <ClubsGridSkeleton count={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="w-10 h-10" />}
          title="No clubs found matching your criteria"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((club) => (
            <div
              key={club.id}
              className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs flex flex-col justify-between space-y-4 hover:border-primary/40 transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary font-mono font-bold text-sm flex items-center justify-center shrink-0">
                    {getInitials(club.name, 'CL')}
                  </div>
                  <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                    {club.slug}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold font-sans text-primary leading-tight">
                    {club.name}
                  </h3>
                  <p className="font-mono text-xs text-secondary mt-0.5">
                    Identifier: #{club.slug}
                  </p>
                </div>

                {club.description ? (
                  <p className="text-xs text-on-surface-variant font-sans line-clamp-3 leading-relaxed">
                    {club.description}
                  </p>
                ) : (
                  <p className="text-xs text-on-surface-variant/60 italic font-sans">
                    No public description provided yet.
                  </p>
                )}

                <div className="pt-2 space-y-1.5 font-sans text-xs border-t border-surface-container">
                  {club.president_name && (
                    <div className="flex items-center gap-2 text-on-surface">
                      <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span className="text-on-surface-variant">President:</span>
                      <span className="font-medium truncate">{club.president_name}</span>
                    </div>
                  )}

                  {club.vice_president_name && (
                    <div className="flex items-center gap-2 text-on-surface">
                      <Award className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      <span className="text-on-surface-variant">Vice Pres:</span>
                      <span className="font-medium truncate">{club.vice_president_name}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-on-surface-variant">
                  {club.member_count ?? 0} {(club.member_count ?? 0) === 1 ? 'member' : 'members'}
                </span>
                {(isDeveloper ||
                  isFaculty ||
                  hasPermission('action.clubs.manage') ||
                  canManageClub(club.id)) ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveClubIdForMembers(club.id)}
                    className="h-7 px-2.5 rounded-lg text-xs font-medium border-outline-variant/60 gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-primary" />
                    <span>Manage Members</span>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setActiveClubIdForMembers(club.id)}
                    className="h-7 px-2.5 rounded-lg text-xs font-medium text-primary gap-1.5"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>View Roster</span>
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ClubMembersDialog
        club={activeClubForMembers}
        isOpen={Boolean(activeClubForMembers)}
        onClose={() => setActiveClubIdForMembers(null)}
        canManage={
          Boolean(activeClubForMembers) &&
          (isDeveloper ||
            isFaculty ||
            hasPermission('action.clubs.manage') ||
            canManageClub(activeClubForMembers!.id))
        }
        onMembershipChanged={fetchClubs}
      />
    </div>
  );
}
