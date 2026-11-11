'use client';

import React, { useState } from 'react';
import {
  Archive,
  Search,
  Github,
  ExternalLink,
  Code2,
  FolderGit2,
  Sparkles,
} from 'lucide-react';
import { Input } from '@/components/ui/input';

interface VaultProject {
  id: string;
  title: string;
  team: string;
  category: string;
  description: string;
  techStack: string[];
  githubUrl: string;
  demoUrl?: string;
  stars: number;
}

const VAULT_DATA: VaultProject[] = [
  {
    id: 'vault-1',
    title: 'Autonomous Campus Navigation Drone',
    team: 'Aero Club SNSCT',
    category: 'Robotics & Hardware',
    description: 'Autonomous quadcopter mapping campus pedestrian pathways using ROS2 and LiDAR point clouds.',
    techStack: ['ROS2', 'Python', 'C++', 'LiDAR', 'OpenCV'],
    githubUrl: 'https://github.com/snsct-aero/quad-nav',
    demoUrl: 'https://youtube.com',
    stars: 38,
  },
  {
    id: 'vault-2',
    title: 'NIAT Campus Connect Portal',
    team: 'FOSS Collective & Dev Team',
    category: 'Full-Stack Web',
    description: 'High performance real-time campus operating system for student compliance, club circulars, and event ticketing.',
    techStack: ['Next.js 14', 'TypeScript', 'Tailwind', 'Supabase RLS'],
    githubUrl: 'https://github.com/MysticKoder/niat-sns-campus-connect',
    stars: 64,
  },
  {
    id: 'vault-3',
    title: 'Smart Waste Segregation IoT Bin',
    team: 'IoT & Embedded Society',
    category: 'IoT & Sustainability',
    description: 'Edge-AI enabled smart bin sorting recyclable vs organic waste with ultrasonic fill-level tracking.',
    techStack: ['ESP32', 'Edge Impulse', 'MQTT', 'FreeRTOS'],
    githubUrl: 'https://github.com/snsct-iot/smart-bin',
    stars: 29,
  },
];

export function ShowcaseVaultView() {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = VAULT_DATA.filter((item) => {
    return (
      item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.team.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.techStack.some((t) => t.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  });

  return (
    <div className="w-full max-w-7xl mx-auto px-6 py-8 space-y-6">
      {/* Top Header */}
      <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Archive className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-sans text-on-surface">
              Showcase &amp; Resource Vault
            </h2>
            <p className="text-sm text-on-surface-variant font-sans">
              Archived repositories, award-winning capstones, and open-source contributions
            </p>
          </div>
        </div>
        <span className="font-mono text-xs px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-semibold self-start sm:self-auto">
          {filtered.length} Projects Verified
        </span>
      </div>

      {/* Search Input */}
      <div className="relative w-full max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
        <Input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search projects, technologies, student teams..."
          className="pl-9 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-xs"
        />
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="bg-surface-container-lowest p-5 rounded-2xl border border-surface-container shadow-xs flex flex-col justify-between space-y-4 hover:border-primary/40 transition-all"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed">
                  {item.category}
                </span>
                <span className="font-mono text-xs text-on-surface-variant">
                  ⭐ {item.stars} Stars
                </span>
              </div>

              <div>
                <h3 className="text-base font-bold font-sans text-primary">
                  {item.title}
                </h3>
                <p className="font-sans text-xs text-secondary font-medium mt-0.5">
                  By {item.team}
                </p>
              </div>

              <p className="text-xs text-on-surface-variant font-sans leading-relaxed">
                {item.description}
              </p>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {item.techStack.map((tech) => (
                  <span
                    key={tech}
                    className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-surface-container flex items-center justify-between gap-2">
              <a
                href={item.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-full bg-surface-container hover:bg-surface-container-high text-on-surface font-sans text-xs flex items-center gap-1.5 transition-colors"
              >
                <Github className="w-3.5 h-3.5" />
                <span>Source Code</span>
              </a>

              {item.demoUrl && (
                <a
                  href={item.demoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-full bg-primary text-on-primary hover:bg-primary-container font-sans text-xs flex items-center gap-1.5 transition-colors shadow-2xs"
                >
                  <span>Live Demo</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
