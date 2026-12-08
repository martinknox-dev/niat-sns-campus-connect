'use client';

import React, { useEffect, useState } from 'react';
import { Archive, Edit3, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FormErrorAlert } from '@/components/shared/FormErrorAlert';
import { TagChipInput } from '@/components/shared/TagChipInput';
import { useAuth } from '@/context/AuthContext';
import { createClient } from '@/lib/supabase/client';
import { logClientAction } from '@/lib/auditLogger';
import {
  dispatchCampusPushNotification,
  dispatchTargetedPushNotification,
} from '@/app/actions/notifications';
import { showcaseSchema } from '@/lib/validations';
import { getErrorMessage } from '@/lib/utils';
import { toast } from 'sonner';
import type { ShowcaseProject } from '@/features/vault/types';

const BASE_CATEGORIES = [
  'Full-Stack Web',
  'AI & Machine Learning',
  'Mobile App',
  'IoT & Sustainability',
  'Robotics & Hardware',
  'Game Dev',
  'Open Source',
] as const;

const SUGGESTED_TECH = [
  'Next.js',
  'TypeScript',
  'React',
  'Tailwind CSS',
  'Supabase',
  'Python',
  'Node.js',
  'PostgreSQL',
  'FastAPI',
  'Docker',
];

export interface ShowcaseFormDialogProps {
  mode: 'create' | 'edit';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
  initialItem?: ShowcaseProject | null;
  onSaved: () => void;
}

export function ShowcaseFormDialog({
  mode,
  open,
  onOpenChange,
  canManage,
  initialItem,
  onSaved,
}: ShowcaseFormDialogProps) {
  const [supabase] = useState(() => createClient());
  const { user } = useAuth();

  const [title, setTitle] = useState('');
  const [team, setTeam] = useState('');
  const [category, setCategory] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  const [description, setDescription] = useState('');
  const [techStack, setTechStack] = useState<string[]>([]);
  const [githubUrl, setGithubUrl] = useState('');
  const [demoUrl, setDemoUrl] = useState('');
  const [publishDirectly, setPublishDirectly] = useState(canManage);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (mode === 'edit' && initialItem) {
      setTitle(initialItem.title);
      setTeam(initialItem.team);
      const isBase = BASE_CATEGORIES.includes(initialItem.category as (typeof BASE_CATEGORIES)[number]);
      setCategory(isBase ? initialItem.category : 'custom');
      setCustomCategory(isBase ? '' : initialItem.category);
      setDescription(initialItem.description || '');
      setTechStack(Array.isArray(initialItem.tech_stack) ? initialItem.tech_stack : []);
      setGithubUrl(initialItem.github_url);
      setDemoUrl(initialItem.demo_url || '');
      setPublishDirectly(initialItem.status === 'published');
    } else {
      setTitle('');
      setTeam('');
      setCategory('');
      setCustomCategory('');
      setDescription('');
      setTechStack([]);
      setGithubUrl('');
      setDemoUrl('');
      setPublishDirectly(canManage);
    }
  }, [open, mode, initialItem, canManage]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = showcaseSchema.safeParse({
      title,
      team,
      category,
      customCategory,
      description,
      techStack,
      githubUrl,
      demoUrl,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Please check the showcase project fields.');
      return;
    }

    const v = parsed.data;
    const finalCategory = v.category === 'custom' ? v.customCategory.trim() : v.category.trim();

    setIsSaving(true);
    try {
      if (mode === 'create') {
        const status = canManage && publishDirectly ? 'published' : 'pending_review';
        const { error } = await supabase.from('campus_showcases').insert({
          title: v.title,
          team: v.team,
          category: finalCategory,
          description: v.description,
          tech_stack: v.techStack,
          github_url: v.githubUrl,
          demo_url: v.demoUrl || null,
          status,
          created_by: user?.id || null,
        });

        if (error) throw error;

        await logClientAction(supabase, {
          actionType: 'showcase.create',
          category: 'club',
          description: `Created showcase project: "${v.title}" (${status})`,
        });

        if (status === 'published') {
          void dispatchCampusPushNotification({
            category: 'resources',
            title: `New Vault Project: ${v.title}`,
            body: `${v.team} · ${finalCategory}`,
            url: '/vault',
            tag: `showcase-${Date.now()}`,
          });
        } else {
          void dispatchTargetedPushNotification({
            category: 'resources',
            notifyStaff: true,
            title: `Vault Review Needed: ${v.title}`,
            body: `${v.team} submitted a project for review.`,
            url: '/reviews',
            tag: `review-showcase-${Date.now()}`,
          });
        }

        toast.success(
          status === 'published'
            ? `Project "${v.title}" added to Campus Vault!`
            : `Project "${v.title}" submitted for authority review!`
        );
      } else if (initialItem) {
        const { data: updatedRows, error } = await supabase
          .from('campus_showcases')
          .update({
            title: v.title,
            team: v.team,
            category: finalCategory,
            description: v.description,
            tech_stack: v.techStack,
            github_url: v.githubUrl,
            demo_url: v.demoUrl || null,
            status: publishDirectly ? 'published' : 'pending_review',
            updated_at: new Date().toISOString(),
          })
          .eq('id', initialItem.id)
          .select('id');

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error('Showcase project could not be updated or permission was denied.');
        }

        await logClientAction(supabase, {
          actionType: 'showcase.update',
          category: 'club',
          description: `Updated showcase project: "${v.title}"`,
        });

        if (publishDirectly) {
          void dispatchCampusPushNotification({
            category: 'resources',
            title: `New Vault Project: ${v.title}`,
            body: `${v.team} · ${finalCategory}`,
            url: '/vault',
            tag: `showcase-${initialItem.id}`,
          });
        }

        toast.success(`Project "${v.title}" updated successfully.`);
      }

      onOpenChange(false);
      onSaved();
    } catch (err: unknown) {
      setErrorMsg(
        getErrorMessage(err, `Failed to ${mode === 'create' ? 'submit' : 'update'} project.`)
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[95vw] rounded-2xl bg-surface-container-lowest border border-outline-variant/60 shadow-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold font-sans text-on-surface flex items-center gap-2">
            {mode === 'create' ? (
              <Archive className="w-5 h-5 text-primary" />
            ) : (
              <Edit3 className="w-5 h-5 text-primary" />
            )}
            <span>
              {mode === 'edit'
                ? 'Edit Project Entry'
                : canManage
                  ? 'Add Showcase Project'
                  : 'Submit Project to Campus Vault'}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-on-surface-variant">
            {mode === 'edit'
              ? 'Update project details or links.'
              : canManage
                ? 'Add a project directly to Showcase Vault.'
                : 'Submit a project for review before it goes live.'}
          </DialogDescription>
        </DialogHeader>

        <FormErrorAlert message={errorMsg} onDismiss={() => setErrorMsg(null)} />

        <form onSubmit={handleSubmit} className="space-y-3.5 py-2">
          <div className="space-y-1">
            <Label className="text-xs font-semibold">Project Title *</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Autonomous Campus Navigation Drone"
              required
              className="rounded-xl text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Author / Team *</Label>
              <Input
                value={team}
                onChange={(e) => setTeam(e.target.value)}
                placeholder="e.g. Aero Club SNSCT"
                required
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Category *</Label>
              <Select value={category || undefined} onValueChange={setCategory}>
                <SelectTrigger className="w-full h-10 rounded-xl border-outline-variant bg-surface-container-lowest text-xs text-on-surface">
                  <SelectValue placeholder="Select One..." />
                </SelectTrigger>
                <SelectContent>
                  {BASE_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                  <SelectItem value="custom">Other / Custom Category...</SelectItem>
                </SelectContent>
              </Select>
              {category === 'custom' && (
                <Input
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="Enter custom category..."
                  className="rounded-xl text-xs mt-1.5"
                  required
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">GitHub Repository URL *</Label>
              <Input
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/..."
                required
                className="rounded-xl text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Live Demo URL (Optional)</Label>
              <Input
                value={demoUrl}
                onChange={(e) => setDemoUrl(e.target.value)}
                placeholder="https://..."
                className="rounded-xl text-xs"
              />
            </div>
          </div>

          <TagChipInput
            label="Tech Stack *"
            tags={techStack}
            onChange={setTechStack}
            suggestedTags={SUGGESTED_TECH}
            prefixHash={false}
            placeholder={techStack.length === 0 ? 'Type tech and press Enter...' : '+ Add tech...'}
          />

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Summary of the architecture, problem solved, and key features..."
              className="rounded-xl text-xs"
            />
          </div>

          {(mode === 'edit' || canManage) && (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-container-low border border-surface-container text-xs">
              <Checkbox
                id="vault-direct-publish"
                checked={publishDirectly}
                onCheckedChange={(checked) => setPublishDirectly(Boolean(checked))}
              />
              <label htmlFor="vault-direct-publish" className="cursor-pointer font-medium text-on-surface">
                {mode === 'edit'
                  ? 'Published publicly in Campus Vault'
                  : 'Publish directly to campus vault'}
              </label>
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving} className="rounded-xl bg-primary text-on-primary">
              {isSaving && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              <span>
                {mode === 'edit'
                  ? 'Save Changes'
                  : canManage && publishDirectly
                    ? 'Publish Now'
                    : 'Submit for Review'}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
