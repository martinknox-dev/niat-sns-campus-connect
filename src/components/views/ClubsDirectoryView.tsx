'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Search,
  Crown,
  Award,
  UserPlus,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { ClubsGridSkeleton } from '@/components/skeletons/CampusSkeletons';
import { ClubMembersDialog } from '@/components/modals/ClubMembersDialog';
import { getInitials } from '@/lib/utils';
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

export function ClubsDirectoryView() {
  const [supabase] = useState(() => createClient());
  const { isDeveloper, isFaculty, canManageClub, hasPermission } = useAuth();
  const [clubs, setClubs] = useState<ClubWithLeadership[]>(() => clubsMemoryCache || []);
  const [isLoading, setIsLoading] = useState(() => !clubsMemoryCache);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortOption, setSortOption] = useState<ClubDirectorySortOption>('name-asc');
  const [activeClubForMembers, setActiveClubForMembers] = useState<ClubWithLeadership | null>(null);

  const fetchClubs = useCallback(async () => {
    if (!clubsMemoryCache) {
      setIsLoading(true);
    }
    try {
      const { data: clubsData, error } = await supabase
        .from('clubs')
        .select('*')
        .order('name', { ascending: true });

      if (!error && clubsData) {
        const [{ data: profiles }, { data: membershipRows }] = await Promise.all([
          supabase.from('profiles').select('id, full_name'),
          supabase.from('club_memberships').select('club_id'),
        ]);

        const profileMap = new Map((profiles || []).map((p) => [p.id, p.full_name]));
        const countMap = new Map<string, number>();
        (membershipRows || []).forEach((m) => {
          countMap.set(m.club_id, (countMap.get(m.club_id) || 0) + 1);
        });

        const enriched = clubsData.map((club) => ({
          ...club,
          president_name: club.president_id ? profileMap.get(club.president_id) : null,
          vice_president_name: club.vice_president_id ? profileMap.get(club.vice_president_id) : null,
          member_count: countMap.get(club.id) || 0,
        }));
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
    fetchClubs();
  }, [fetchClubs]);

  const filtered = clubs
    .filter((club) => {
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
      <div className="bg-surface-container-lowest p-4 sm:p-6 rounded-2xl border border-outline-variant/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-sans text-on-surface">
              Clubs &amp; Student Chapters Directory
            </h2>
            <p className="text-sm text-on-surface-variant font-sans">
              Discover official campus technical societies, sports teams, and cultural collectives
            </p>
          </div>
        </div>
        <span className="font-mono text-xs px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-semibold self-start sm:self-auto">
          {filtered.length} Registered Clubs
        </span>
      </div>

      {/* Search Input & Sort */}
      <div className="flex items-center gap-2 w-full max-w-lg">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search club name, slug, president, vice president..."
            className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-xs"
          />
        </div>
        <SortDropdown
          options={CLUB_DIRECTORY_SORT_OPTIONS}
          value={sortOption}
          onChange={setSortOption}
        />
      </div>

      {/* Clubs Grid */}
      {isLoading ? (
        <ClubsGridSkeleton count={6} />
      ) : filtered.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-surface-container p-12 text-center text-on-surface-variant">
          <Users className="w-10 h-10 mx-auto text-outline mb-2" />
          <p className="text-sm font-medium">No clubs found matching your criteria</p>
        </div>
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
                    onClick={() => setActiveClubForMembers(club)}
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
                    onClick={() => setActiveClubForMembers(club)}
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
        onClose={() => setActiveClubForMembers(null)}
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
