'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useActiveSections } from '@/hooks/useActiveSections';
import { formatClassLabel, useCampusFilterFacets } from '@/hooks/useCampusFilterFacets';

export interface TargetAudienceFieldProps {
  label?: string;
  required?: boolean;
  targetSection: string;
  targetClassIds: string[];
  onChange: (next: { targetSection: string; targetClassIds: string[] }) => void;
  isScopedClassRep?: boolean;
  repSections?: string[];
  repClassIds?: string[];
  triggerClassName?: string;
}

export function TargetAudienceField({
  label = 'Target Audience',
  required = false,
  targetSection,
  targetClassIds,
  onChange,
  isScopedClassRep = false,
  repSections = [],
  repClassIds = [],
  triggerClassName,
}: TargetAudienceFieldProps) {
  const { classes, classById } = useCampusFilterFacets();
  const activeSections = useActiveSections();

  const [isMultiClassMode, setIsMultiClassMode] = useState(() => targetClassIds.length > 1);

  useEffect(() => {
    if (targetClassIds.length > 1) {
      setIsMultiClassMode(true);
    } else if (targetClassIds.length === 0 && targetSection && targetSection !== '') {
      setIsMultiClassMode(false);
    }
  }, [targetClassIds.length, targetSection]);

  const normalizedRepSections = useMemo(
    () => repSections.map((s) => s.toUpperCase()),
    [repSections]
  );

  const allowedClasses = useMemo(() => {
    if (!isScopedClassRep) return classes;
    if (repClassIds.length > 0) {
      return classes.filter((c) => repClassIds.includes(c.id));
    }
    return classes.filter((c) => normalizedRepSections.includes(c.section.toUpperCase()));
  }, [classes, isScopedClassRep, repClassIds, normalizedRepSections]);

  const allowedSections = useMemo(() => {
    if (!isScopedClassRep) return activeSections;
    return activeSections.filter((sec) => normalizedRepSections.includes(sec.toUpperCase()));
  }, [activeSections, isScopedClassRep, normalizedRepSections]);

  const selectValue = useMemo(() => {
    if (isMultiClassMode || targetClassIds.length > 1) return '__multi__';
    if (targetClassIds.length === 1) return `cls:${targetClassIds[0]}`;
    if (!targetSection) return undefined;
    if (targetSection.toUpperCase() === 'ALL') return 'ALL';
    return `sec:${targetSection.toUpperCase()}`;
  }, [isMultiClassMode, targetClassIds, targetSection]);

  const handleSelectChange = (val: string) => {
    if (val === '__multi__') {
      setIsMultiClassMode(true);
      onChange({
        targetSection: targetClassIds.length > 0 ? targetSection : '',
        targetClassIds,
      });
      return;
    }

    setIsMultiClassMode(false);
    if (val === 'ALL') {
      onChange({ targetSection: 'ALL', targetClassIds: [] });
      return;
    }
    if (val.startsWith('cls:')) {
      const classId = val.slice(4);
      const matched = classById.get(classId);
      onChange({
        targetSection: matched?.section?.toUpperCase() || 'ALL',
        targetClassIds: [classId],
      });
      return;
    }
    if (val.startsWith('sec:')) {
      onChange({
        targetSection: val.slice(4).toUpperCase(),
        targetClassIds: [],
      });
    }
  };

  const handleToggleClass = (classId: string, checked: boolean) => {
    const nextIds = checked
      ? Array.from(new Set([...targetClassIds, classId]))
      : targetClassIds.filter((id) => id !== classId);

    if (nextIds.length === 0) {
      onChange({ targetSection: '', targetClassIds: [] });
      return;
    }

    const uniqueSections = new Set(
      nextIds
        .map((id) => classById.get(id)?.section?.toUpperCase())
        .filter((s): s is string => Boolean(s))
    );
    const derivedSection =
      uniqueSections.size === 1 ? Array.from(uniqueSections)[0] : 'ALL';

    onChange({
      targetSection: derivedSection,
      targetClassIds: nextIds,
    });
  };

  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold text-on-surface">
        {label} {required && <span className="text-rose-500">*</span>}
      </Label>
      <Select
        value={selectValue}
        onValueChange={handleSelectChange}
        disabled={
          isScopedClassRep &&
          allowedClasses.length <= 1 &&
          allowedSections.length <= 1
        }
      >
        <SelectTrigger className={triggerClassName || 'rounded-xl border-outline-variant/60'}>
          <SelectValue placeholder="Select target audience..." />
        </SelectTrigger>
        <SelectContent className="rounded-xl">
          {!isScopedClassRep && (
            <SelectItem value="ALL">All Classes &amp; Sections (Campus-Wide)</SelectItem>
          )}
          {allowedClasses.length > 0 && (
            <>
              {allowedClasses.map((cls) => (
                <SelectItem key={cls.id} value={`cls:${cls.id}`}>
                  Class: {formatClassLabel(cls, true)}
                </SelectItem>
              ))}
            </>
          )}
          {allowedSections.map((sec) => (
            <SelectItem key={sec} value={`sec:${sec}`}>
              Section {sec} (All Classes)
            </SelectItem>
          ))}
          {allowedClasses.length > 1 && (
            <SelectItem value="__multi__">Multiple Specific Classes...</SelectItem>
          )}
        </SelectContent>
      </Select>

      {isMultiClassMode && allowedClasses.length > 1 && (
        <div className="mt-2 p-2.5 rounded-xl bg-surface-container-low border border-outline-variant/40 max-h-36 overflow-y-auto space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-on-surface-variant pb-1">
            <span>
              Select specific classes ({targetClassIds.length} selected)
            </span>
            {targetClassIds.length > 0 && (
              <button
                type="button"
                onClick={() => onChange({ targetSection: '', targetClassIds: [] })}
                className="text-primary hover:underline font-medium"
              >
                Clear
              </button>
            )}
          </div>
          {allowedClasses.map((cls) => {
            const isChecked = targetClassIds.includes(cls.id);
            return (
              <label
                key={cls.id}
                className="flex items-center gap-2 text-xs text-on-surface cursor-pointer py-0.5"
              >
                <Checkbox
                  checked={isChecked}
                  onCheckedChange={(checked) => handleToggleClass(cls.id, Boolean(checked))}
                />
                <span className="truncate">{formatClassLabel(cls, true)}</span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
