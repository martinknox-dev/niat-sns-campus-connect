'use client';

import React, { useState } from 'react';
import {
  Compass,
  Search,
  Users,
  Plus,
  Send,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { Input } from '@/components/ui/input';

interface TeamListing {
  id: string;
  projectName: string;
  event: string;
  leadName: string;
  leadRole: string;
  lookingFor: string[];
  teamSize: string;
  description: string;
}

const TEAMS_DATA: TeamListing[] = [
  {
    id: 'team-1',
    projectName: 'Autonomous Agriculture Rover',
    event: 'Smart India Hackathon 2026',
    leadName: 'Martin Knox (Sec A)',
    leadRole: 'Hardware & Embedded Lead',
    lookingFor: ['Next.js Developer', 'Computer Vision Specialist', 'UI/UX Designer'],
    teamSize: '3 / 6 Members Filled',
    description: 'Building an automated weed-detection rover for dryland farmers. We have the chassis and motor drivers ready; seeking frontend dashboard and model integration peers.',
  },
  {
    id: 'team-2',
    projectName: 'MedChain EHR Platform',
    event: 'National HealthTech Hackathon',
    leadName: 'Naveen Kumar (Sec B)',
    leadRole: 'Backend Lead',
    lookingFor: ['Smart Contract Dev', 'Mobile App Dev (Flutter)', 'Pitch Lead'],
    teamSize: '2 / 4 Members Filled',
    description: 'Decentralized electronic health records with patient-consented access logs. Need mobile dev to complete prototype before submission deadline.',
  },
  {
    id: 'team-3',
    projectName: 'Campus Eco-Footprint Tracker',
    event: 'Odd Sem Sustainability Capstone',
    leadName: 'Priya Dharshini (Sec A)',
    leadRole: 'Data Science Lead',
    lookingFor: ['Full Stack Engineer', 'Technical Writer'],
    teamSize: '2 / 5 Members Filled',
    description: 'Analyzing campus cafeteria waste and solar panel power generation. Looking for a collaborator to turn python notebooks into an interactive dashboard.',
  },
];

export function TeamFinderView() {
  const [searchTerm, setSearchTerm] = useState('');
  const [requestedIds, setRequestedIds] = useState<Set<string>>(new Set());

  const filtered = TEAMS_DATA.filter((team) => {
    return (
      team.projectName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      team.event.toLowerCase().includes(searchTerm.toLowerCase()) ||
      team.lookingFor.some((role) => role.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  });

  const handleRequestJoin = (id: string) => {
    setRequestedIds((prev) => new Set(prev).add(id));
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-6 py-8 space-y-6">
      {/* Top Header */}
      <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-sans text-on-surface">
              Campus Team Finder
            </h2>
            <p className="text-sm text-on-surface-variant font-sans">
              Form multi-disciplinary squads for hackathons, engineering competitions, and capstones
            </p>
          </div>
        </div>
        <span className="font-mono text-xs px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-semibold self-start sm:self-auto">
          {filtered.length} Squads Recruiting
        </span>
      </div>

      {/* Search Input */}
      <div className="relative w-full max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
        <Input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search required roles (e.g. Next.js, AI/ML, Flutter)..."
          className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-xs"
        />
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((team) => {
          const isRequested = requestedIds.has(team.id);
          return (
            <div
              key={team.id}
              className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs flex flex-col justify-between space-y-4 hover:border-primary/40 transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                    {team.event}
                  </span>
                  <div className="flex items-center gap-1 font-mono text-xs text-on-surface-variant">
                    <Users className="w-3.5 h-3.5" />
                    <span>{team.teamSize}</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-base font-bold font-sans text-primary">
                    {team.projectName}
                  </h3>
                  <p className="font-sans text-xs text-secondary font-medium mt-0.5">
                    Lead: {team.leadName} ({team.leadRole})
                  </p>
                </div>

                <p className="text-xs text-on-surface-variant font-sans leading-relaxed">
                  {team.description}
                </p>

                <div className="space-y-1.5 pt-1">
                  <span className="font-mono text-[10px] uppercase font-bold text-on-surface-variant block">
                    Seeking Teammates In:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {team.lookingFor.map((role) => (
                      <span
                        key={role}
                        className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-primary/10 text-primary font-medium"
                      >
                        +{role}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-surface-container flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => handleRequestJoin(team.id)}
                  disabled={isRequested}
                  className={`w-full py-2 rounded-full font-sans text-xs flex items-center justify-center gap-1.5 font-medium transition-all active:scale-95 ${
                    isRequested
                      ? 'bg-emerald-100 text-emerald-800 cursor-default'
                      : 'bg-primary text-on-primary hover:bg-primary-container shadow-2xs'
                  }`}
                >
                  {isRequested ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Request Sent to Lead</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Request to Join Squad</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
