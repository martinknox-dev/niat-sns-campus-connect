'use client';

import React from 'react';
import {
  UserCheck,
  Users,
  MapPin,
  ShieldCheck,
  Landmark,
  GraduationCap,
  ImageIcon,
  Sparkles,
} from 'lucide-react';
import type { AutofillCategoryIconKey } from '../types';

export function CategoryIcon({
  icon,
  className = 'w-4 h-4 text-secondary shrink-0',
}: {
  icon: AutofillCategoryIconKey;
  className?: string;
}) {
  switch (icon) {
    case 'user':
      return <UserCheck className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'map-pin':
      return <MapPin className={className} />;
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'landmark':
      return <Landmark className={className} />;
    case 'graduation-cap':
      return <GraduationCap className={className} />;
    case 'image':
      return <ImageIcon className={className} />;
    case 'sparkles':
    default:
      return <Sparkles className={className} />;
  }
}
