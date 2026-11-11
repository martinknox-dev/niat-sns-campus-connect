'use client';

import React, { useState } from 'react';
import {
  Briefcase,
  Search,
  ExternalLink,
  Calendar,
  DollarSign,
  Building2,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { Input } from '@/components/ui/input';

interface Opportunity {
  id: string;
  title: string;
  issuer: string;
  type: 'internship' | 'hackathon' | 'research' | 'fellowship';
  reward: string;
  deadline: string;
  description: string;
  tags: string[];
  applyUrl: string;
}

const OPPORTUNITIES_DATA: Opportunity[] = [
  {
    id: 'opp-1',
    title: 'Google Developer Student Clubs Core Team 2026',
    issuer: 'GDG Campus Chapter',
    type: 'fellowship',
    reward: 'Certificate & Mentorship',
    deadline: 'Aug 30, 2026',
    description: 'Looking for enthusiastic student leads in Web, Cloud, AI/ML, and Community Outreach to organize technical workshops.',
    tags: ['Community', 'Leadership', 'Google Cloud', 'Events'],
    applyUrl: 'https://gdg.community.dev',
  },
  {
    id: 'opp-2',
    title: 'Summer AI Research Fellow - Smart Campus Mobility',
    issuer: 'Centre for Intelligent Systems (SNSCT)',
    type: 'research',
    reward: '₹12,000 / month',
    deadline: 'Sep 10, 2026',
    description: 'Undergraduate research opportunity working on real-time computer vision models for campus shuttle and pedestrian flow analysis.',
    tags: ['PyTorch', 'Computer Vision', 'Edge AI', 'Research'],
    applyUrl: 'https://snsct.org/research',
  },
  {
    id: 'opp-3',
    title: 'Smart India Hackathon 2026 - Internal College Round',
    issuer: 'Innovation & Incubation Cell',
    type: 'hackathon',
    reward: '₹1,00,000 Prize Pool',
    deadline: 'Aug 25, 2026',
    description: 'Submit your solution for government problem statements. Top 5 teams represent SNS Institutions at the national level.',
    tags: ['National Hackathon', 'GovTech', 'Product', 'Hardware/Software'],
    applyUrl: 'https://sih.gov.in',
  },
  {
    id: 'opp-4',
    title: 'Frontend Engineer Intern (Next.js & Supabase)',
    issuer: 'Campus Tech Innovations',
    type: 'internship',
    reward: '₹15,000 / month',
    deadline: 'Sep 05, 2026',
    description: 'Hands-on development role building modern web applications for campus automation and student club portals.',
    tags: ['Next.js', 'TypeScript', 'Tailwind', 'Supabase'],
    applyUrl: 'https://careers.snsct.org',
  },
];

export function OpportunitiesView() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());

  const filtered = OPPORTUNITIES_DATA.filter((item) => {
    const matchesSearch =
      item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.issuer.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.tags.some((t) => t.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesType = selectedType === 'all' || item.type === selectedType;
    return matchesSearch && matchesType;
  });

  const handleApply = (id: string, url: string) => {
    setAppliedIds((prev) => new Set(prev).add(id));
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-6 py-8 space-y-6">
      {/* Top Header */}
      <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-sans text-on-surface">
              Opportunities &amp; Career Hub
            </h2>
            <p className="text-sm text-on-surface-variant font-sans">
              Verified campus internships, research fellowships, and hackathon programs
            </p>
          </div>
        </div>
        <span className="font-mono text-xs px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-semibold self-start sm:self-auto">
          {filtered.length} Active Listings
        </span>
      </div>

      {/* Filter Bar & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'All Opportunities' },
            { id: 'internship', label: 'Internships' },
            { id: 'hackathon', label: 'Hackathons' },
            { id: 'research', label: 'Research' },
            { id: 'fellowship', label: 'Fellowships' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedType(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-sans transition-all ${
                selectedType === tab.id
                  ? 'bg-primary text-on-primary font-medium shadow-xs'
                  : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search roles, skills, clubs..."
            className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-xs"
          />
        </div>
      </div>

      {/* Opportunities Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((item) => {
          const isApplied = appliedIds.has(item.id);
          return (
            <div
              key={item.id}
              className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs flex flex-col justify-between space-y-4 hover:border-primary/40 transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                    {item.type}
                  </span>
                  <div className="flex items-center gap-1 font-mono text-xs text-on-surface-variant">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Closes {item.deadline}</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-base font-bold font-sans text-primary">
                    {item.title}
                  </h3>
                  <div className="flex items-center gap-1.5 font-sans text-xs text-secondary font-medium mt-0.5">
                    <Building2 className="w-3.5 h-3.5" />
                    <span>{item.issuer}</span>
                  </div>
                </div>

                <p className="text-xs text-on-surface-variant font-sans leading-relaxed">
                  {item.description}
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-3">
                <div className="flex items-center gap-1 font-mono text-xs text-emerald-700 font-semibold">
                  <DollarSign className="w-3.5 h-3.5" />
                  <span>{item.reward}</span>
                </div>

                <button
                  type="button"
                  onClick={() => handleApply(item.id, item.applyUrl)}
                  className={`px-4 py-1.5 rounded-full font-sans text-xs flex items-center gap-1.5 font-medium transition-all active:scale-95 ${
                    isApplied
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-primary text-on-primary hover:bg-primary-container shadow-2xs'
                  }`}
                >
                  {isApplied ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Applied</span>
                    </>
                  ) : (
                    <>
                      <span>Apply Now</span>
                      <ExternalLink className="w-3.5 h-3.5" />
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
