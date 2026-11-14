# Unified Settings, Linked Devices & Advanced Multi-Attribute Filtering Design

## 1. Overview
This specification delivers three core capabilities to `niat-sns-campus-connect`:
1. **Unified Settings & Preferences Modal (`SettingsDialog.tsx`)**: Central hub with tabs for General Preferences (theme switcher, card density, section scope, cache purge), Notifications (sound cues, circular alerts, form deadlines, event notifications), and Linked Devices.
2. **Linked Devices Tracking & Revocation**: Backed by a dedicated `public.user_devices` table in Supabase PostgreSQL with strict RLS, client user-agent resolution (`deviceTracker.ts`), active session indicators, and individual/bulk session termination.
3. **Full-Fledged Multi-Attribute Filtering**:
   - **Home Feed Filter Matrix**: Filter circulars by Issuing Club, Target Section Scope, Category, Advisory/Pinned status, and Timeframe recency.
   - **Account Management Filter Matrix**: Filter campus profiles by System Role, Club Affiliation, Section, and Avatar customization status.

---

## 2. Database Schema: `public.user_devices`

### Table Definition
```sql
CREATE TABLE IF NOT EXISTS public.user_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  device_name TEXT NOT NULL,
  device_type TEXT NOT NULL DEFAULT 'desktop', -- 'desktop', 'mobile', 'tablet'
  browser TEXT,
  os TEXT,
  ip_address TEXT,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_current BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_devices_user_id ON public.user_devices(user_id);
CREATE INDEX IF NOT EXISTS idx_user_devices_last_active ON public.user_devices(last_active_at DESC);
```

### Row Level Security (RLS)
```sql
ALTER TABLE public.user_devices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_devices_select_own_or_dev"
ON public.user_devices FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR public.is_developer());

CREATE POLICY "user_devices_insert_own_or_dev"
ON public.user_devices FOR INSERT TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()) OR public.is_developer());

CREATE POLICY "user_devices_update_own_or_dev"
ON public.user_devices FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()) OR public.is_developer())
WITH CHECK (user_id = (SELECT auth.uid()) OR public.is_developer());

CREATE POLICY "user_devices_delete_own_or_dev"
ON public.user_devices FOR DELETE TO authenticated
USING (user_id = (SELECT auth.uid()) OR public.is_developer());
```

---

## 3. Client Components & Data Flow

### 3.1 Device Tracker (`src/lib/deviceTracker.ts`)
- Resolves device specs: OS (Windows, macOS, Linux, iOS, Android), Browser (Chrome, Safari, Edge, Firefox), Device Type (Desktop, Mobile, Tablet).
- Generates/reads `campus_device_id` in `localStorage`.
- Upserts the record into `public.user_devices` using Supabase client on user authentication.

### 3.2 Unified Settings Dialog (`src/components/modals/SettingsDialog.tsx`)
- Tab navigation: `general`, `notifications`, `devices`.
- Controlled via `isOpen`, `initialTab`, and `onClose`.
- Live theme switching: System, Dark, Light.
- Real-time device revocation with Sonner toast confirmation.

### 3.3 Home Feed Filter Matrix (`src/components/feed/FeedFilterDialog.tsx`)
- Integrates with `FeedControlBar.tsx` (button with badge counter).
- Controls filters: `clubId`, `targetSection`, `category`, `pinnedOnly`, `timeframe`.

### 3.4 Dev Accounts Filter Matrix (`src/components/dev/AccountFilterDialog.tsx`)
- Integrates with `AccountManagementView.tsx`.
- Controls filters: `role`, `clubId`, `section`, `hasAvatar`.
