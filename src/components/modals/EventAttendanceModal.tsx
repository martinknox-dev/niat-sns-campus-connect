'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  CheckCircle2,
  Clock,
  Search,
  UserCheck,
  Users,
  Download,
  Loader2,
  RefreshCw,
  XCircle,
  Building2,
  MapPin,
  Calendar,
  Sparkles,
  Camera,
  CameraOff,
  FlipHorizontal,
  Upload,
  Volume2,
  VolumeX,
  ScanLine,
  AlertTriangle,
} from 'lucide-react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { logClientAction } from '@/lib/auditLogger';
import { formatDateWithTime, formatRelativeTime } from '@/lib/dateUtils';
import { getInitials } from '@/lib/utils';
import { toast } from 'sonner';
import type { EventPass, EventRegistration } from '@/types';

interface EventAttendanceModalProps {
  event: EventPass | null;
  isOpen: boolean;
  onClose: () => void;
  onAttendanceChanged?: () => void;
}

export function EventAttendanceModal({
  event,
  isOpen,
  onClose,
  onAttendanceChanged,
}: EventAttendanceModalProps) {
  const [supabase] = useState(() => createClient());
  const { user, isDeveloper, isFaculty, isClassRep, repClassIds, hasNonRepPermission } = useAuth();
  const isScopedClassRep =
    isClassRep &&
    !isDeveloper &&
    !isFaculty &&
    !hasNonRepPermission('action.events.manage') &&
    !hasNonRepPermission('page.reports');

  const [registrations, setRegistrations] = useState<EventRegistration[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'attended' | 'not_attended'>('all');

  // Fast check-in scanner/code input
  const [checkInMode, setCheckInMode] = useState<'camera' | 'manual'>('camera');
  const [quickCodeInput, setQuickCodeInput] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);

  // Real-time Camera Scanner states
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isCameraStarting, setIsCameraStarting] = useState(false);
  const [cameraFacingMode, setCameraFacingMode] = useState<'environment' | 'user'>('environment');
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastScanFeedback, setLastScanFeedback] = useState<{
    status: 'success' | 'warning' | 'error';
    message: string;
    name?: string;
    code: string;
    time: string;
  } | null>(null);

  const scannerInstanceRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scanCooldownRef = useRef<number>(0);
  const startTokenRef = useRef<number>(0);

  // Play auditory tone feedback for scan confirmations
  const playAudioCue = useCallback(
    (type: 'success' | 'warning' | 'error') => {
      if (isAudioMuted || typeof window === 'undefined') return;
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        const now = ctx.currentTime;
        if (type === 'success') {
          // Cheerful high double tone
          osc.type = 'sine';
          osc.frequency.setValueAtTime(880, now);
          osc.frequency.exponentialRampToValueAtTime(1760, now + 0.12);
          gain.gain.setValueAtTime(0.25, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
          osc.start(now);
          osc.stop(now + 0.18);
        } else if (type === 'warning') {
          // Medium advisory tone
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(520, now);
          gain.gain.setValueAtTime(0.2, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
          osc.start(now);
          osc.stop(now + 0.2);
        } else {
          // Low buzz error tone
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(240, now);
          osc.frequency.exponentialRampToValueAtTime(180, now + 0.25);
          gain.gain.setValueAtTime(0.25, now);
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
          osc.start(now);
          osc.stop(now + 0.25);
        }
      } catch {
        // Fallback gracefully if Web Audio is blocked
      }
    },
    [isAudioMuted]
  );

  // Fetch attendees with profile resolution
  const fetchAttendees = useCallback(async () => {
    if (!event) return;
    try {
      const { data: regData, error: regErr } = await supabase
        .from('event_registrations')
        .select(`
          id,
          event_id,
          user_id,
          pass_code,
          status,
          registered_at,
          attended_at,
          checked_in_by,
          notes,
          profiles:user_id (
            id,
            full_name,
            roll_no,
            section,
            avatar_url,
            class_id
          )
        `)
        .eq('event_id', event.id)
        .order('registered_at', { ascending: true });

      if (regErr) {
        console.error('Error fetching event attendees:', regErr);
        toast.error('Failed to load attendees list.');
        return;
      }

      if (regData) {
        const scopedRows = isScopedClassRep
          ? regData.filter((row: any) => row.profiles?.class_id && repClassIds.includes(row.profiles.class_id))
          : regData;
        const mapped: EventRegistration[] = scopedRows.map((row: any) => ({
          id: row.id,
          eventId: row.event_id,
          userId: row.user_id,
          passCode: row.pass_code,
          status: row.status,
          registeredAt: row.registered_at,
          attendedAt: row.attended_at,
          checkedInBy: row.checked_in_by,
          notes: row.notes,
          attendeeName: row.profiles?.full_name || 'Anonymous Student',
          attendeeRollNo: row.profiles?.roll_no || null,
          attendeeSection: row.profiles?.section || null,
          attendeeAvatarUrl: row.profiles?.avatar_url || null,
        }));
        setRegistrations(mapped);
      }
    } catch (err) {
      console.error('Failed to fetch attendees:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [event, isScopedClassRep, repClassIds, supabase]);

  useEffect(() => {
    if (isOpen && event) {
      setIsLoading(true);
      fetchAttendees();
    }
  }, [isOpen, event, fetchAttendees]);

  // One-click Toggle Attendance for an individual attendee
  const handleToggleAttendance = async (reg: EventRegistration) => {
    if (!user || !event) return;
    const isCurrentlyAttended = reg.status === 'attended';
    const newStatus = isCurrentlyAttended ? 'registered' : 'attended';
    const attendedAtTimestamp = isCurrentlyAttended ? null : new Date().toISOString();

    setTogglingUserId(reg.userId);

    try {
      const { error } = await supabase
        .from('event_registrations')
        .update({
          status: newStatus,
          attended_at: attendedAtTimestamp,
          checked_in_by: isCurrentlyAttended ? null : user.id,
        })
        .eq('id', reg.id);

      if (error) throw error;

      // Optimistically update local state
      setRegistrations((prev) =>
        prev.map((r) =>
          r.id === reg.id
            ? {
                ...r,
                status: newStatus,
                attendedAt: attendedAtTimestamp,
                checkedInBy: isCurrentlyAttended ? null : user.id,
              }
            : r
        )
      );

      await logClientAction(supabase, {
        actionType: isCurrentlyAttended ? 'event.attendance_undo' : 'event.attendance_checkin',
        category: 'club',
        description: `${isCurrentlyAttended ? 'Revoked' : 'Marked'} attendance for ${reg.attendeeName} in "${event.title}"`,
        metadata: { event_id: event.id, attendee_id: reg.userId, pass_code: reg.passCode },
      });

      toast.success(
        isCurrentlyAttended
          ? `Check-in revoked for ${reg.attendeeName}`
          : `Checked in: ${reg.attendeeName} (${reg.attendeeRollNo || 'Pass: ' + reg.passCode})`
      );

      if (onAttendanceChanged) onAttendanceChanged();
    } catch (err: any) {
      console.error('Error toggling attendance:', err);
      toast.error(`Failed to update attendance: ${err.message || 'Unknown error'}`);
    } finally {
      setTogglingUserId(null);
    }
  };

  // Unified Attendee Check-In Worker
  const performCheckIn = useCallback(
    async (match: EventRegistration, method: 'camera_scanner' | 'manual_code' | 'file_upload') => {
      if (!user || !event) return;

      const nowTimeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      if (match.status === 'attended') {
        playAudioCue('warning');
        setLastScanFeedback({
          status: 'warning',
          name: match.attendeeName,
          code: match.passCode,
          message: `${match.attendeeName} (${match.attendeeRollNo || match.passCode}) is already checked in.`,
          time: nowTimeStr,
        });
        toast.info(`${match.attendeeName} is already checked in.`);
        return;
      }

      try {
        const attendedAtTimestamp = new Date().toISOString();
        const { error } = await supabase
          .from('event_registrations')
          .update({
            status: 'attended',
            attended_at: attendedAtTimestamp,
            checked_in_by: user.id,
          })
          .eq('id', match.id);

        if (error) throw error;

        setRegistrations((prev) =>
          prev.map((r) =>
            r.id === match.id
              ? {
                  ...r,
                  status: 'attended',
                  attendedAt: attendedAtTimestamp,
                  checkedInBy: user.id,
                }
              : r
          )
        );

        playAudioCue('success');
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          try {
            navigator.vibrate(150);
          } catch {}
        }

        setLastScanFeedback({
          status: 'success',
          name: match.attendeeName,
          code: match.passCode,
          message: `Verified: ${match.attendeeName} (${match.attendeeRollNo || 'Pass: ' + match.passCode}) checked in!`,
          time: nowTimeStr,
        });

        await logClientAction(supabase, {
          actionType: 'event.attendance_checkin',
          category: 'club',
          description: `Checked in ${match.attendeeName} via ${method} for "${event.title}"`,
          metadata: {
            event_id: event.id,
            attendee_id: match.userId,
            pass_code: match.passCode,
            method,
          },
        });

        toast.success(`Verified & Checked in: ${match.attendeeName}!`);
        if (onAttendanceChanged) onAttendanceChanged();
      } catch (err: any) {
        console.error('Check-in error:', err);
        playAudioCue('error');
        setLastScanFeedback({
          status: 'error',
          code: match.passCode,
          message: `Check-in failed: ${err.message || 'Database error'}`,
          time: nowTimeStr,
        });
        toast.error(`Check-in failed: ${err.message || 'Unknown error'}`);
      }
    },
    [user, event, supabase, playAudioCue, onAttendanceChanged]
  );

  // Process code extracted from Barcode / QR Scan or File
  const processScannedPayload = useCallback(
    async (rawText: string, method: 'camera_scanner' | 'file_upload' = 'camera_scanner') => {
      const now = Date.now();
      // Debounce fast repeats within 2 seconds
      if (now - scanCooldownRef.current < 2000) return;
      scanCooldownRef.current = now;

      let cleanCode = (rawText || '').trim();
      if (!cleanCode) return;

      // Handle JSON payload formatted passes (e.g. { "passCode": "...", "rollNo": "..." })
      if (cleanCode.startsWith('{') && cleanCode.endsWith('}')) {
        try {
          const parsed = JSON.parse(cleanCode);
          cleanCode = parsed.passCode || parsed.pass_code || parsed.rollNo || parsed.roll_no || cleanCode;
        } catch {}
      }

      const query = cleanCode.toUpperCase();
      const match = registrations.find(
        (r) =>
          r.passCode.toUpperCase() === query ||
          (r.attendeeRollNo && r.attendeeRollNo.toUpperCase() === query)
      );

      const nowTimeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      if (!match) {
        playAudioCue('error');
        setLastScanFeedback({
          status: 'error',
          code: cleanCode,
          message: `Unrecognized Pass or Roll No: "${cleanCode}" is not registered for this event.`,
          time: nowTimeStr,
        });
        toast.error(`No registration found matching "${cleanCode}".`);
        return;
      }

      await performCheckIn(match, method);
    },
    [registrations, performCheckIn, playAudioCue]
  );

  const processScannedPayloadRef = useRef(processScannedPayload);
  processScannedPayloadRef.current = processScannedPayload;

  const cleanupScannerInstance = useCallback(async () => {
    const scanner = scannerInstanceRef.current;
    scannerInstanceRef.current = null;
    if (!scanner) return;
    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }
      scanner.clear();
    } catch (err) {
      console.error('Error stopping camera scanner:', err);
    }
  }, []);

  // Stop camera stream safely
  const stopCamera = useCallback(async () => {
    startTokenRef.current += 1;
    await cleanupScannerInstance();
    setIsCameraStarting(false);
    setIsCameraActive(false);
  }, [cleanupScannerInstance]);

  // Start live camera scanner
  const startCamera = useCallback(
    async (facing: 'environment' | 'user' = cameraFacingMode) => {
      if (typeof window === 'undefined') return;

      if (!navigator?.mediaDevices?.getUserMedia) {
        setCameraError(
          'Camera access is unavailable in this browser context. Ensure the site is opened over HTTPS or localhost.'
        );
        setIsCameraStarting(false);
        setIsCameraActive(false);
        return;
      }

      const token = ++startTokenRef.current;

      try {
        setCameraError(null);
        await cleanupScannerInstance();

        if (token !== startTokenRef.current) return;

        // Mount the viewport container before measuring & starting Html5Qrcode
        setIsCameraActive(true);
        setIsCameraStarting(true);

        let element: HTMLElement | null = null;
        for (let attempt = 0; attempt < 15; attempt++) {
          if (token !== startTokenRef.current) return;
          const candidate = document.getElementById('attendance-barcode-viewport');
          if (candidate && candidate.clientWidth > 0) {
            element = candidate;
            break;
          }
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        }

        if (!element || token !== startTokenRef.current) {
          setIsCameraStarting(false);
          setIsCameraActive(false);
          return;
        }

        const scanner = new Html5Qrcode('attendance-barcode-viewport', {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.UPC_A,
          ],
          verbose: false,
        });

        scannerInstanceRef.current = scanner;

        const config = {
          fps: 12,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
            const minEdge = Math.max(200, Math.min(viewfinderWidth, viewfinderHeight));
            const edge = Math.min(minEdge - 24, Math.max(160, Math.floor(minEdge * 0.72)));
            return { width: edge, height: edge };
          },
          aspectRatio: 1,
        };

        const onDecode = (decodedText: string) => {
          void processScannedPayloadRef.current(decodedText, 'camera_scanner');
        };
        const onFrameError = () => {
          // Ignore per-frame decode misses
        };

        try {
          await scanner.start({ facingMode: facing }, config, onDecode, onFrameError);
        } catch (primaryErr: any) {
          if (token !== startTokenRef.current) {
            await cleanupScannerInstance();
            return;
          }

          const errName = primaryErr?.name || '';
          const errMsg = String(primaryErr?.message || primaryErr || '').toLowerCase();
          const isPermissionDenied =
            errName === 'NotAllowedError' ||
            errName === 'PermissionDeniedError' ||
            errMsg.includes('permission');

          if (isPermissionDenied) {
            throw primaryErr;
          }

          // Fallback for laptops/devices lacking the requested facing camera
          const fallbackFacing: 'environment' | 'user' =
            facing === 'environment' ? 'user' : 'environment';

          try {
            await scanner.start({ facingMode: fallbackFacing }, config, onDecode, onFrameError);
            if (token === startTokenRef.current) {
              setCameraFacingMode(fallbackFacing);
            }
          } catch {
            const cameras = await Html5Qrcode.getCameras().catch(() => []);
            if (cameras.length > 0) {
              await scanner.start(cameras[0].id, config, onDecode, onFrameError);
            } else {
              throw primaryErr;
            }
          }
        }

        if (token !== startTokenRef.current) {
          await cleanupScannerInstance();
          return;
        }

        setIsCameraStarting(false);
      } catch (err: any) {
        if (token !== startTokenRef.current) return;
        console.error('Failed to initialize camera scanner:', err);
        await cleanupScannerInstance();

        const errName = err?.name || '';
        const errMsg = String(err?.message || err || '');
        const lower = errMsg.toLowerCase();
        const isPerm =
          errName === 'NotAllowedError' ||
          errName === 'PermissionDeniedError' ||
          lower.includes('permission');
        const isInUse =
          errName === 'NotReadableError' ||
          errName === 'AbortError' ||
          lower.includes('in use') ||
          lower.includes('could not start video source');
        const isNotFound =
          errName === 'NotFoundError' ||
          errName === 'OverconstrainedError' ||
          lower.includes('requested device not found');

        setCameraError(
          isPerm
            ? 'Camera permission denied. Please allow camera access in browser permissions or use manual check-in.'
            : isInUse
            ? 'Camera is currently in use by another app or tab. Close the other video app and retry.'
            : isNotFound
            ? 'No camera device was detected on this device. Use Upload Image or Manual Input instead.'
            : errMsg || 'Unable to access camera. Please check device camera availability.'
        );
        setIsCameraStarting(false);
        setIsCameraActive(false);
      }
    },
    [cameraFacingMode, cleanupScannerInstance]
  );

  // Switch between back and front camera
  const handleToggleFacingMode = async () => {
    const nextFacing = cameraFacingMode === 'environment' ? 'user' : 'environment';
    setCameraFacingMode(nextFacing);
    if (isCameraActive) {
      await startCamera(nextFacing);
    }
  };

  // Image Upload Scanner Fallback
  const handleScanUploadedFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      let scanner = scannerInstanceRef.current;
      let shouldCleanup = false;
      if (!scanner) {
        scanner = new Html5Qrcode('attendance-file-scratch', {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.UPC_A,
          ],
          verbose: false,
        });
        shouldCleanup = true;
      }

      const decodedText = await scanner.scanFile(file, false);
      await processScannedPayload(decodedText, 'file_upload');

      if (shouldCleanup) {
        scanner.clear();
      }
    } catch {
      playAudioCue('error');
      toast.error('Could not detect a valid QR or Barcode in the uploaded image.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Stop camera when modal closes or unmounts
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setLastScanFeedback(null);
    }
  }, [isOpen, stopCamera]);

  // Clean up scanner on unmount
  useEffect(() => {
    return () => {
      if (scannerInstanceRef.current) {
        try {
          if (scannerInstanceRef.current.isScanning) {
            scannerInstanceRef.current.stop();
          }
          scannerInstanceRef.current.clear();
        } catch {}
      }
    };
  }, []);

  // Quick Pass Code or Roll Number Check-In (Manual Form)
  const handleQuickCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = quickCodeInput.trim().toUpperCase();
    if (!query || !user || !event) return;

    setIsScanning(true);
    const match = registrations.find(
      (r) =>
        r.passCode.toUpperCase() === query ||
        (r.attendeeRollNo && r.attendeeRollNo.toUpperCase() === query)
    );

    if (!match) {
      playAudioCue('error');
      toast.error(`No registration found matching "${query}".`);
      setIsScanning(false);
      return;
    }

    await performCheckIn(match, 'manual_code');
    setQuickCodeInput('');
    setIsScanning(false);
  };

  // Mark all not-yet-attended attendees as present
  const handleMarkAllPresent = async () => {
    if (!user || !event) return;
    const pendingAttendees = registrations.filter((r) => r.status !== 'attended');
    if (pendingAttendees.length === 0) {
      toast.info('All attendees are already checked in!');
      return;
    }

    const confirm = window.confirm(
      `Mark all ${pendingAttendees.length} remaining registered attendees as present?`
    );
    if (!confirm) return;

    try {
      const now = new Date().toISOString();
      const pendingIds = pendingAttendees.map((r) => r.id);

      const { error } = await supabase
        .from('event_registrations')
        .update({
          status: 'attended',
          attended_at: now,
          checked_in_by: user.id,
        })
        .in('id', pendingIds);

      if (error) throw error;

      setRegistrations((prev) =>
        prev.map((r) =>
          pendingIds.includes(r.id)
            ? { ...r, status: 'attended', attendedAt: now, checkedInBy: user.id }
            : r
        )
      );

      await logClientAction(supabase, {
        actionType: 'event.attendance_mark_all',
        category: 'club',
        description: `Marked all (${pendingAttendees.length}) attendees present for "${event.title}"`,
        metadata: { event_id: event.id, count: pendingAttendees.length },
      });

      toast.success(`Successfully checked in all ${pendingAttendees.length} attendees!`);
      if (onAttendanceChanged) onAttendanceChanged();
    } catch (err: any) {
      console.error('Bulk check-in failed:', err);
      toast.error('Failed to complete bulk attendance.');
    }
  };

  // Export attendee list as CSV
  const handleExportCSV = () => {
    if (!event || registrations.length === 0) {
      toast.info('No attendee data to export.');
      return;
    }

    const headers = [
      'Roll Number',
      'Student Name',
      'Section',
      'Pass Code',
      'Status',
      'Registered At',
      'Attended At',
    ];

    const rows = registrations.map((r) => [
      `"${r.attendeeRollNo || ''}"`,
      `"${r.attendeeName || ''}"`,
      `"${r.attendeeSection || ''}"`,
      `"${r.passCode}"`,
      `"${r.status === 'attended' ? 'Attended' : 'Registered / Not Attended'}"`,
      `"${r.registeredAt ? formatDateWithTime(r.registeredAt) : ''}"`,
      `"${r.attendedAt ? formatDateWithTime(r.attendedAt) : 'N/A'}"`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const sanitizedTitle = event.title.replace(/[^a-zA-Z0-9]/g, '_');
    link.setAttribute('download', `${sanitizedTitle}_Attendance_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success('Attendance spreadsheet exported successfully!');
  };

  // Filtered attendees
  const filteredRegistrations = useMemo(() => {
    return registrations.filter((r) => {
      if (statusFilter === 'attended' && r.status !== 'attended') return false;
      if (statusFilter === 'not_attended' && r.status === 'attended') return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesName = (r.attendeeName || '').toLowerCase().includes(q);
        const matchesRoll = (r.attendeeRollNo || '').toLowerCase().includes(q);
        const matchesCode = (r.passCode || '').toLowerCase().includes(q);
        const matchesSection = (r.attendeeSection || '').toLowerCase().includes(q);

        if (!matchesName && !matchesRoll && !matchesCode && !matchesSection) {
          return false;
        }
      }

      return true;
    });
  }, [registrations, statusFilter, searchTerm]);

  // Derived metrics
  const totalCount = registrations.length;
  const attendedCount = registrations.filter((r) => r.status === 'attended').length;
  const notAttendedCount = totalCount - attendedCount;
  const attendanceRate = totalCount > 0 ? Math.round((attendedCount / totalCount) * 100) : 0;

  if (!event) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl w-full rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-2xl max-h-[90vh] overflow-y-auto p-0 flex flex-col">
        {/* Modal Top Header */}
        <div className="bg-primary text-on-primary p-6 rounded-t-2xl space-y-2">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/10 text-white flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold font-sans text-on-primary">
                  Event Attendance &amp; Check-In
                </DialogTitle>
                <DialogDescription className="text-xs text-on-primary/80 font-sans">
                  Live verification, digital pass check-in, and attendance tracking
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsRefreshing(true);
                  fetchAttendees();
                }}
                disabled={isRefreshing}
                className="rounded-xl text-xs bg-white/10 text-white border-white/20 hover:bg-white/20 gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>Sync</span>
              </Button>
            </div>
          </div>

          {/* Event Context Pill Bar */}
          <div className="flex items-center gap-3 pt-2 text-xs font-mono flex-wrap text-white/90">
            <span className="font-bold uppercase tracking-wider">{event.club}</span>
            <span>•</span>
            <span className="truncate">{event.title}</span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              {event.venue}
            </span>
            <span>•</span>
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {event.time}
            </span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 flex-1">
          {/* 1. Quick Stats Overview Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-surface-container-low p-3.5 rounded-xl border border-surface-container space-y-1">
              <span className="font-mono text-[11px] text-on-surface-variant block">Total Registered</span>
              <div className="flex items-baseline gap-2">
                <span className="font-sans text-xl font-bold text-on-surface">{totalCount}</span>
                {event.slotsCapacity && (
                  <span className="font-mono text-xs text-on-surface-variant">/ {event.slotsCapacity} max</span>
                )}
              </div>
            </div>

            <div className="bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800/40 space-y-1">
              <span className="font-mono text-[11px] text-emerald-800 dark:text-emerald-300 block">
                Checked In
              </span>
              <span className="font-sans text-xl font-bold text-emerald-700 dark:text-emerald-300">
                {attendedCount}
              </span>
            </div>

            <div className="bg-amber-50/50 dark:bg-amber-950/20 p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/40 space-y-1">
              <span className="font-mono text-[11px] text-amber-800 dark:text-amber-300 block">
                Not Checked In
              </span>
              <span className="font-sans text-xl font-bold text-amber-700 dark:text-amber-300">
                {notAttendedCount}
              </span>
            </div>

            <div className="bg-surface-container-low p-3.5 rounded-xl border border-surface-container space-y-1">
              <span className="font-mono text-[11px] text-on-surface-variant block">Attendance Rate</span>
              <span className="font-sans text-xl font-bold text-primary">
                {attendanceRate}%
              </span>
            </div>
          </div>

          {/* 2. Fast Check-In: Camera Barcode Scanner & Manual Entry Hub */}
          <div className="bg-surface-container-low p-4 rounded-2xl border border-surface-container space-y-3">
            {/* Mode Switcher & Quick Controls */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 p-1 bg-surface-container-lowest rounded-xl border border-surface-container">
                <button
                  type="button"
                  onClick={() => {
                    setCheckInMode('camera');
                    if (!isCameraActive) {
                      startCamera();
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-sans font-medium transition-all flex items-center gap-1.5 ${
                    checkInMode === 'camera'
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Camera Scanner</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCheckInMode('manual');
                    stopCamera();
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-sans font-medium transition-all flex items-center gap-1.5 ${
                    checkInMode === 'manual'
                      ? 'bg-primary text-on-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Manual Input</span>
                </button>
              </div>

              {/* Utility Tools */}
              <div className="flex items-center gap-1.5">
                {checkInMode === 'camera' && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleToggleFacingMode}
                      title="Flip camera (Back / Front)"
                      className="h-8 px-2.5 rounded-xl text-xs bg-surface-container-lowest text-on-surface-variant hover:text-on-surface gap-1"
                    >
                      <FlipHorizontal className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline capitalize">{cameraFacingMode}</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsAudioMuted(!isAudioMuted)}
                      title={isAudioMuted ? 'Unmute check-in sound' : 'Mute check-in sound'}
                      className={`h-8 px-2.5 rounded-xl text-xs bg-surface-container-lowest gap-1 ${
                        isAudioMuted ? 'text-amber-600 dark:text-amber-400' : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {isAudioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </Button>
                  </>
                )}

                {/* File Upload Scanner */}
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleScanUploadedFile}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  title="Scan QR/Barcode from screenshot or photo"
                  className="h-8 px-2.5 rounded-xl text-xs bg-surface-container-lowest text-on-surface-variant hover:text-on-surface gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Upload Image</span>
                </Button>
              </div>
            </div>

            {/* Hidden DOM element for file scanning */}
            <div id="attendance-file-scratch" className="hidden" />

            {/* Camera Scanner View */}
            {checkInMode === 'camera' ? (
              <div className="space-y-3 pt-1">
                {cameraError ? (
                  <div className="p-4 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/40 rounded-xl space-y-2 text-center">
                    <AlertTriangle className="w-5 h-5 text-rose-600 mx-auto" />
                    <p className="text-xs text-rose-800 dark:text-rose-300 font-medium">{cameraError}</p>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => startCamera()}
                        className="rounded-xl text-xs bg-rose-600 hover:bg-rose-700 text-white"
                      >
                        Retry Camera
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setCheckInMode('manual')}
                        className="rounded-xl text-xs"
                      >
                        Use Manual Input
                      </Button>
                    </div>
                  </div>
                ) : !isCameraActive ? (
                  <div className="p-8 text-center bg-surface-container-lowest border border-dashed border-outline-variant/60 rounded-2xl space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                      <Camera className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider font-mono">
                        Ready to Scan Digital Passes
                      </h4>
                      <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
                        Activate your camera to scan attendees&apos; QR codes or barcodes in real time. Continuous scanning is enabled.
                      </p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => startCamera()}
                      className="bg-primary text-on-primary hover:bg-primary/90 rounded-xl text-xs px-5 shadow-xs gap-2"
                    >
                      <ScanLine className="w-4 h-4" />
                      <span>Start Camera Scanner</span>
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Viewfinder Container */}
                    <div className="relative w-full max-w-[300px] aspect-square mx-auto rounded-2xl overflow-hidden bg-black border-2 border-primary/40 shadow-inner flex items-center justify-center">
                      <div
                        id="attendance-barcode-viewport"
                        className="w-full h-full [&_video]:w-full [&_video]:h-full [&_video]:object-cover [&_#qr-shaded-region]:hidden"
                      />

                      {isCameraStarting ? (
                        <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-2 text-white text-xs font-mono">
                          <Loader2 className="w-6 h-6 animate-spin text-primary" />
                          <span>Starting camera...</span>
                        </div>
                      ) : (
                        /* Viewfinder Targeting Overlays */
                        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                          <div className="relative w-48 h-48 border border-primary/40 rounded-xl">
                            {/* Corner Markers */}
                            <div className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-4 border-l-4 border-primary rounded-tl-md" />
                            <div className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-4 border-r-4 border-primary rounded-tr-md" />
                            <div className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-4 border-l-4 border-primary rounded-bl-md" />
                            <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-4 border-r-4 border-primary rounded-br-md" />

                            {/* Animated Scan Line */}
                            <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent shadow-[0_0_8px_rgba(59,130,246,0.8)] animate-pulse" />
                          </div>
                        </div>
                      )}

                      {/* Camera Active Badge */}
                      <div className="absolute top-2 left-2 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded-full flex items-center gap-1.5 text-[10px] text-emerald-400 font-mono">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                        <span>{isCameraStarting ? 'Initializing' : 'Live Scanner'}</span>
                      </div>

                      {/* Camera Off Button */}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={stopCamera}
                        className="absolute top-2 right-2 h-7 w-7 p-0 rounded-full bg-black/60 text-white hover:bg-black/80"
                        title="Close camera"
                      >
                        <CameraOff className="w-3.5 h-3.5" />
                      </Button>
                    </div>

                    <p className="text-center font-mono text-[11px] text-on-surface-variant">
                      Align QR Code or Barcode inside the viewfinder to verify attendee automatically.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              /* Manual Input Form */
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="font-sans text-xs font-semibold text-on-surface flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                    <span>Enter Pass Code or Student Roll Number</span>
                  </span>
                  <span className="font-mono text-[10px] text-on-surface-variant">Press Enter to Check In</span>
                </div>

                <form onSubmit={handleQuickCheckIn} className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Input
                      value={quickCodeInput}
                      onChange={(e) => setQuickCodeInput(e.target.value)}
                      placeholder="e.g. SNSCT-EVT-XXXX-1234 or 7376231CS101"
                      className="rounded-xl border-outline-variant/60 font-mono text-xs bg-surface-container-lowest"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={isScanning || !quickCodeInput.trim()}
                    className="bg-primary text-on-primary hover:bg-primary/90 rounded-xl text-xs font-medium px-4 shrink-0 shadow-xs gap-1.5"
                  >
                    {isScanning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>Check In</span>
                  </Button>
                </form>
              </div>
            )}

            {/* Live Scan Result Banner */}
            {lastScanFeedback && (
              <div
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-1 duration-200 ${
                  lastScanFeedback.status === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : lastScanFeedback.status === 'warning'
                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                    : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {lastScanFeedback.status === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  {lastScanFeedback.status === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />}
                  {lastScanFeedback.status === 'error' && <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}

                  <div className="min-w-0 text-xs">
                    <p className="font-semibold truncate">{lastScanFeedback.message}</p>
                    <p className="font-mono text-[10px] opacity-80">
                      Code: {lastScanFeedback.code} • At {lastScanFeedback.time}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setLastScanFeedback(null)}
                  className="h-6 w-6 p-0 rounded-full shrink-0 opacity-70 hover:opacity-100"
                >
                  <XCircle className="w-3.5 h-3.5" />
                </Button>
              </div>
            )}
          </div>

          {/* 3. Filter Tabs & Search Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Status Pills */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
                  statusFilter === 'all'
                    ? 'bg-primary text-on-primary font-semibold shadow-xs'
                    : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span>All Registered</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                    statusFilter === 'all' ? 'bg-white/20 text-white' : 'bg-surface-container-high'
                  }`}
                >
                  {totalCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('attended')}
                className={`px-3 py-1 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
                  statusFilter === 'attended'
                    ? 'bg-emerald-600 text-white font-semibold shadow-xs'
                    : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>Checked In</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                    statusFilter === 'attended'
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  {attendedCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('not_attended')}
                className={`px-3 py-1 rounded-full text-xs font-sans transition-all flex items-center gap-1.5 ${
                  statusFilter === 'not_attended'
                    ? 'bg-amber-600 text-white font-semibold shadow-xs'
                    : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Clock className="w-3 h-3" />
                <span>Not Checked In</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full font-medium ${
                    statusFilter === 'not_attended'
                      ? 'bg-white/20 text-white'
                      : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {notAttendedCount}
                </span>
              </button>
            </div>

            {/* Search Attendee */}
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search attendee..."
                className="pl-8 bg-surface-container-lowest rounded-xl border-outline-variant/60 text-xs h-8"
              />
            </div>
          </div>

          {/* 4. Attendee Table / Cards List */}
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <Loader2 className="w-7 h-7 animate-spin text-primary" />
              <p className="text-xs text-on-surface-variant font-mono">Loading attendee list...</p>
            </div>
          ) : filteredRegistrations.length === 0 ? (
            <div className="bg-surface-container-low p-8 rounded-2xl border border-dashed border-outline-variant text-center space-y-2">
              <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center mx-auto text-on-surface-variant">
                <Users className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-semibold text-on-surface font-sans">
                {searchTerm || statusFilter !== 'all'
                  ? 'No attendees match your search or filter.'
                  : 'No students have registered for this event yet.'}
              </h4>
              <p className="text-xs text-on-surface-variant">
                Registrations will appear in real time as students claim digital passes.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {filteredRegistrations.map((reg) => {
                const isAttended = reg.status === 'attended';
                const isToggling = togglingUserId === reg.userId;

                return (
                  <div
                    key={reg.id}
                    className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                      isAttended
                        ? 'bg-emerald-50/30 dark:bg-emerald-950/20 border-emerald-300/80 dark:border-emerald-800/60'
                        : 'bg-surface-container-lowest border-surface-container hover:border-outline-variant/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Avatar Initials */}
                      <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                        {getInitials(reg.attendeeName || 'Student')}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs text-on-surface truncate">
                            {reg.attendeeName}
                          </span>
                          {reg.attendeeRollNo && (
                            <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-surface-container text-on-surface-variant shrink-0">
                              {reg.attendeeRollNo}
                            </span>
                          )}
                          {reg.attendeeSection && (
                            <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-surface-container-high text-on-surface-variant shrink-0">
                              Sec {reg.attendeeSection}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 pt-0.5 text-[11px] text-on-surface-variant font-mono">
                          <span className="text-primary font-semibold">Pass: {reg.passCode}</span>
                          <span>•</span>
                          <span>Reg {formatRelativeTime(reg.registeredAt)}</span>
                          {isAttended && reg.attendedAt && (
                            <>
                              <span>•</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                Attended at {formatDateWithTime(reg.attendedAt)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Toggle Button */}
                    <div className="shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant={isAttended ? 'outline' : 'default'}
                        onClick={() => handleToggleAttendance(reg)}
                        disabled={isToggling}
                        className={`rounded-xl text-xs h-8 px-3 gap-1.5 transition-all ${
                          isAttended
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300'
                            : 'bg-primary text-on-primary hover:bg-primary/90'
                        }`}
                      >
                        {isToggling ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isAttended ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5" />
                        )}
                        <span>{isAttended ? 'Attended' : 'Check In'}</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer: Bulk Actions & Export */}
        <div className="p-4 bg-surface-container-low border-t border-surface-container flex items-center justify-between gap-3 flex-wrap rounded-b-2xl">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              disabled={registrations.length === 0}
              className="rounded-xl text-xs gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </Button>

            {notAttendedCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleMarkAllPresent}
                className="rounded-xl text-xs gap-1.5 text-emerald-700 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Mark All Present ({notAttendedCount})</span>
              </Button>
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="rounded-xl text-xs"
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
