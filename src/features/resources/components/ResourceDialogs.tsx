'use client';

import React from 'react';
import {
  BookOpen,
  ExternalLink,
  FileText,
  HardDrive,
  Loader2,
  Sparkles,
  Youtube,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormErrorAlert } from '@/components/shared/FormErrorAlert';
import { SupabaseFileDropzone } from '@/components/ui/supabase-file-dropzone';
import { cn, safeExternalUrl } from '@/lib/utils';
import { POPULAR_SUBJECTS } from '../types';

export interface ResourceDialogsProps {
  currentUserId?: string;
  activeVideo: { id: string; title: string; youtubeId: string } | null;
  onCloseVideo: () => void;
  activeDrivePreview: { title: string; previewUrl: string } | null;
  onCloseDrivePreview: () => void;
  isShareOpen: boolean;
  onShareOpenChange: (open: boolean) => void;
  formTitle: string;
  onFormTitleChange: (val: string) => void;
  formType: 'youtube' | 'pdf' | 'article' | 'drive' | '';
  onFormTypeChange: (val: 'youtube' | 'pdf' | 'article' | 'drive') => void;
  formUrl: string;
  onFormUrlChange: (val: string) => void;
  formSubject: string;
  onFormSubjectChange: (val: string) => void;
  customSubject: string;
  onCustomSubjectChange: (val: string) => void;
  formSemester: string;
  onFormSemesterChange: (val: string) => void;
  formDescription: string;
  onFormDescriptionChange: (val: string) => void;
  formLoading: boolean;
  formError: string | null;
  onSaveResource: (e: React.FormEvent) => void;
}

export function ResourceDialogs({
  currentUserId,
  activeVideo,
  onCloseVideo,
  activeDrivePreview,
  onCloseDrivePreview,
  isShareOpen,
  onShareOpenChange,
  formTitle,
  onFormTitleChange,
  formType,
  onFormTypeChange,
  formUrl,
  onFormUrlChange,
  formSubject,
  onFormSubjectChange,
  customSubject,
  onCustomSubjectChange,
  formSemester,
  onFormSemesterChange,
  formDescription,
  onFormDescriptionChange,
  formLoading,
  formError,
  onSaveResource,
}: ResourceDialogsProps) {
  const safeDriveUrl = activeDrivePreview
    ? safeExternalUrl(activeDrivePreview.previewUrl)
    : null;

  return (
    <>
      {activeVideo && (
        <Dialog open={Boolean(activeVideo)} onOpenChange={(open) => !open && onCloseVideo()}>
          <DialogContent className="max-w-3xl rounded-2xl bg-surface-container-lowest p-4 border border-outline-variant/60 shadow-2xl">
            <DialogHeader className="pb-2">
              <DialogTitle className="text-base font-bold font-sans text-on-surface flex items-center gap-2">
                <Youtube className="w-5 h-5 text-rose-500 shrink-0" />
                <span className="truncate">{activeVideo.title}</span>
              </DialogTitle>
            </DialogHeader>

            <div className="relative aspect-video rounded-xl overflow-hidden bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${activeVideo.youtubeId}?autoplay=1`}
                title={activeVideo.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>

            <DialogFooter className="pt-2 flex justify-between items-center gap-2">
              <a
                href={`https://www.youtube.com/watch?v=${activeVideo.youtubeId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open directly on YouTube</span>
              </a>
              <Button
                variant="outline"
                onClick={onCloseVideo}
                className="rounded-xl text-xs"
              >
                Close Player
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {activeDrivePreview && (
        <Dialog
          open={Boolean(activeDrivePreview)}
          onOpenChange={(open) => !open && onCloseDrivePreview()}
        >
          <DialogContent className="max-w-4xl rounded-2xl bg-surface-container-lowest p-4 border border-outline-variant/60 shadow-2xl">
            <DialogHeader className="pb-2">
              <DialogTitle className="text-base font-bold font-sans text-on-surface flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                <span className="truncate">{activeDrivePreview.title}</span>
              </DialogTitle>
            </DialogHeader>

            <div className="relative w-full h-[72vh] rounded-xl overflow-hidden bg-black/5 border border-outline-variant/40">
              {safeDriveUrl && (
                <iframe
                  src={safeDriveUrl}
                  title={activeDrivePreview.title}
                  allow="autoplay"
                  className="w-full h-full border-0"
                />
              )}
            </div>

            <DialogFooter className="pt-2 flex justify-between items-center gap-2">
              {safeDriveUrl ? (
                <a
                  href={safeDriveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in Google Drive</span>
                </a>
              ) : (
                <span />
              )}
              <Button
                variant="outline"
                onClick={onCloseDrivePreview}
                className="rounded-xl text-xs"
              >
                Close Viewer
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      <Dialog open={isShareOpen} onOpenChange={onShareOpenChange}>
        <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-primary" />
              <span>Share Learning Resource</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-on-surface-variant">
              Share a high-quality YouTube video lecture, PDF summary, or study drive link with campus peers.
            </DialogDescription>
          </DialogHeader>

          <FormErrorAlert message={formError} />

          <form onSubmit={onSaveResource} className="space-y-3.5 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Resource Format</Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'youtube', label: 'YouTube', icon: Youtube },
                    { id: 'pdf', label: 'PDF Notes', icon: FileText },
                    { id: 'article', label: 'Article', icon: Sparkles },
                    { id: 'drive', label: 'Drive', icon: HardDrive },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const isSelected = formType === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onFormTypeChange(t.id)}
                      className={cn(
                        'py-2 px-2 rounded-xl border text-xs font-medium transition-all flex flex-col items-center gap-1',
                        isSelected
                          ? 'bg-primary/10 border-primary text-primary font-semibold shadow-2xs'
                          : 'bg-surface-container-lowest border-outline-variant/60 text-on-surface-variant hover:border-outline-variant'
                      )}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">
                Resource Title <span className="text-rose-500">*</span>
              </Label>
              <Input
                value={formTitle}
                onChange={(e) => onFormTitleChange(e.target.value)}
                placeholder="e.g. Complete System Design Primer in 45 Minutes"
                required
                className="rounded-xl text-xs"
              />
            </div>

            {formType === 'pdf' ? (
              <div className="space-y-1">
                <SupabaseFileDropzone
                  bucket="learning-resources"
                  folder={currentUserId || 'shared-pdfs'}
                  value={formUrl}
                  onChange={onFormUrlChange}
                  acceptMode="pdf"
                  previewShape="document"
                  label="Upload PDF Document *"
                  hint="PDF documents up to 25 MB (or toggle to paste external URL)"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Resource URL / Link <span className="text-rose-500">*</span>
                </Label>
                <Input
                  value={formUrl}
                  onChange={(e) => onFormUrlChange(e.target.value)}
                  placeholder={
                    formType === 'youtube'
                      ? 'https://www.youtube.com/watch?v=...'
                      : 'https://...'
                  }
                  required
                  className="rounded-xl text-xs"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Subject / Domain</Label>
                <Select value={formSubject || undefined} onValueChange={onFormSubjectChange}>
                  <SelectTrigger className="w-full h-10 rounded-xl border-outline-variant bg-surface-container-lowest text-xs text-on-surface">
                    <SelectValue placeholder="Select subject..." />
                  </SelectTrigger>
                  <SelectContent>
                    {POPULAR_SUBJECTS.filter((s) => s !== 'All').map((subj) => (
                      <SelectItem key={subj} value={subj}>
                        {subj}
                      </SelectItem>
                    ))}
                    <SelectItem value="Custom">+ Custom Topic</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Target Semester</Label>
                <Select value={formSemester || undefined} onValueChange={onFormSemesterChange}>
                  <SelectTrigger className="w-full h-10 rounded-xl border-outline-variant bg-surface-container-lowest text-xs text-on-surface">
                    <SelectValue placeholder="Select semester..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Semesters</SelectItem>
                    <SelectItem value="Sem 1">Semester 1</SelectItem>
                    <SelectItem value="Sem 2">Semester 2</SelectItem>
                    <SelectItem value="Sem 3">Semester 3</SelectItem>
                    <SelectItem value="Sem 4">Semester 4</SelectItem>
                    <SelectItem value="Sem 5">Semester 5</SelectItem>
                    <SelectItem value="Sem 6">Semester 6</SelectItem>
                    <SelectItem value="Sem 7">Semester 7</SelectItem>
                    <SelectItem value="Sem 8">Semester 8</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {formSubject === 'Custom' && (
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Custom Topic Name</Label>
                <Input
                  value={customSubject}
                  onChange={(e) => onCustomSubjectChange(e.target.value)}
                  placeholder="e.g. Quantum Computing"
                  className="rounded-xl text-xs"
                  required
                />
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs font-semibold">
                Brief Description / Why it helps{' '}
                <span className="text-[10px] text-on-surface-variant font-normal">
                  (Optional)
                </span>
              </Label>
              <Textarea
                value={formDescription}
                onChange={(e) => onFormDescriptionChange(e.target.value)}
                placeholder="Key takeaways, chapters covered, or why this explanation clicked for you..."
                rows={3}
                className="rounded-xl text-xs resize-none"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onShareOpenChange(false)}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={formLoading}
                className="rounded-xl text-xs bg-primary text-on-primary font-semibold"
              >
                {formLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                    Publishing...
                  </>
                ) : (
                  'Share with Campus'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
