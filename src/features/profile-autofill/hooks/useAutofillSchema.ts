'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { logClientAction } from '@/lib/auditLogger';
import { registerCacheReset } from '@/lib/cacheRegistry';
import { autofillSchemaConfigSchema } from '@/lib/validations';
import { getErrorMessage } from '@/lib/utils';
import type { Database, Json } from '@/types/database.types';
import { toast } from 'sonner';
import {
  buildDefaultAutofillSchema,
  normalizeAutofillSchema,
} from '../defaultSchema';
import type {
  AutofillCategoryDefinition,
  AutofillFieldDefinition,
} from '../types';

type SchemaListener = (next: AutofillCategoryDefinition[]) => void;

let cachedCategories: AutofillCategoryDefinition[] | null = null;
let inFlightFetch: Promise<AutofillCategoryDefinition[]> | null = null;
let activeChannel: RealtimeChannel | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let channelSequence = 0;
const schemaListeners = new Set<SchemaListener>();

function broadcastSchema(next: AutofillCategoryDefinition[]) {
  cachedCategories = next;
  schemaListeners.forEach((listener) => listener(next));
}

async function loadAutofillSchema(
  supabase: SupabaseClient<Database>,
  forceRefresh = false
): Promise<AutofillCategoryDefinition[]> {
  if (!forceRefresh && cachedCategories) {
    return cachedCategories;
  }
  if (inFlightFetch) {
    return inFlightFetch;
  }

  inFlightFetch = (async () => {
    try {
      const { data, error } = await supabase
        .from('autofill_schema_config')
        .select('categories')
        .eq('id', 'default')
        .maybeSingle();

      if (error) throw error;

      const resolved =
        data?.categories && Array.isArray(data.categories) && data.categories.length > 0
          ? normalizeAutofillSchema(data.categories)
          : buildDefaultAutofillSchema();

      broadcastSchema(resolved);
      return resolved;
    } catch {
      const fallback = cachedCategories || buildDefaultAutofillSchema();
      cachedCategories = fallback;
      return fallback;
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}

registerCacheReset(() => {
  cachedCategories = null;
  inFlightFetch = null;
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (activeChannel) {
    const supabase = createClient();
    void supabase.removeChannel(activeChannel);
    activeChannel = null;
  }
});

export function useAutofillSchema() {
  const { authUser, user, isDeveloper, isFaculty, hasPermission } = useAuth();
  const [supabase] = useState(() => createClient());
  const [categories, setCategories] = useState<AutofillCategoryDefinition[]>(
    () => cachedCategories || buildDefaultAutofillSchema()
  );
  const [isLoadingSchema, setIsLoadingSchema] = useState(() => cachedCategories === null);
  const [isSavingSchema, setIsSavingSchema] = useState(false);
  const categoriesRef = useRef(categories);
  categoriesRef.current = categories;

  const canManageSchema = useMemo(
    () => isDeveloper || isFaculty || hasPermission('action.forms.manage'),
    [isDeveloper, isFaculty, hasPermission]
  );

  const refreshSchema = useCallback(async () => {
    const next = await loadAutofillSchema(supabase, true);
    setCategories(next);
    setIsLoadingSchema(false);
  }, [supabase]);

  useEffect(() => {
    let isMounted = true;
    const listener: SchemaListener = (next) => {
      if (isMounted) {
        setCategories(next);
        setIsLoadingSchema(false);
      }
    };
    schemaListeners.add(listener);

    if (cachedCategories) {
      setCategories(cachedCategories);
      setIsLoadingSchema(false);
    } else {
      void loadAutofillSchema(supabase).then((resolved) => {
        if (isMounted) {
          setCategories(resolved);
          setIsLoadingSchema(false);
        }
      });
    }

    if (!activeChannel) {
      channelSequence += 1;
      activeChannel = supabase
        .channel(`realtime:autofill_schema_config:${channelSequence}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'autofill_schema_config',
            filter: 'id=eq.default',
          },
          () => {
            if (debounceTimer) clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
              void loadAutofillSchema(supabase, true);
            }, 350);
          }
        )
        .subscribe();
    }

    return () => {
      isMounted = false;
      schemaListeners.delete(listener);
      if (schemaListeners.size === 0 && activeChannel) {
        if (debounceTimer) {
          clearTimeout(debounceTimer);
          debounceTimer = null;
        }
        const channelToRemove = activeChannel;
        activeChannel = null;
        void supabase.removeChannel(channelToRemove);
      }
    };
  }, [supabase]);

  const saveSchema = useCallback(
    async (
      nextCategories: AutofillCategoryDefinition[],
      successMessage?: string
    ): Promise<boolean> => {
      if (!canManageSchema) {
        toast.error('You do not have permission to customize autofill fields.');
        return false;
      }

      const parsed = autofillSchemaConfigSchema.safeParse(nextCategories);
      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message || 'Invalid autofill field structure.');
        return false;
      }

      const previous = categoriesRef.current;
      broadcastSchema(parsed.data);
      setIsSavingSchema(true);

      try {
        const actorId = user?.id || authUser?.id || null;
        const { data, error } = await supabase
          .from('autofill_schema_config')
          .upsert(
            {
              id: 'default',
              categories: parsed.data as unknown as NonNullable<Json>,
              updated_by: actorId,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          )
          .select('id');

        if (error) throw error;
        if (!data || data.length === 0) {
          throw new Error('Schema update was blocked by permissions.');
        }

        await logClientAction(supabase, {
          actionType: 'profile.schema_update',
          category: 'account',
          description: `Updated Autofill Details template (${parsed.data.length} categories)`,
        });

        if (successMessage) {
          toast.success(successMessage);
        }
        return true;
      } catch (err: unknown) {
        broadcastSchema(previous);
        toast.error(getErrorMessage(err, 'Failed to save autofill template changes.'));
        return false;
      } finally {
        setIsSavingSchema(false);
      }
    },
    [authUser?.id, canManageSchema, supabase, user?.id]
  );

  const resetToDefaultSchema = useCallback(async () => {
    const defaults = buildDefaultAutofillSchema();
    return saveSchema(defaults, 'Autofill layout reset to default campus template.');
  }, [saveSchema]);

  const allFields = useMemo<AutofillFieldDefinition[]>(
    () => categories.flatMap((cat) => cat.fields),
    [categories]
  );

  const allFieldKeys = useMemo(
    () => new Set(allFields.map((f) => f.key)),
    [allFields]
  );

  return {
    categories,
    allFields,
    allFieldKeys,
    isLoadingSchema,
    isSavingSchema,
    canManageSchema,
    saveSchema,
    resetToDefaultSchema,
    refreshSchema,
  };
}
