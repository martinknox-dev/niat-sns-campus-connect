export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      autofill_schema_config: {
        Row: {
          categories: NonNullable<Json>
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          categories?: NonNullable<Json>
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          categories?: NonNullable<Json>
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "autofill_schema_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "autofill_schema_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      campus_advisories: {
        Row: {
          action_href: string | null
          action_text: string | null
          created_at: string
          created_by: string | null
          expires_at: string | null
          headline: string
          id: string
          is_active: boolean
          message: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_href?: string | null
          action_text?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          headline?: string
          id?: string
          is_active?: boolean
          message: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          action_href?: string | null
          action_text?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          headline?: string
          id?: string
          is_active?: boolean
          message?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_advisories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_advisories_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      campus_events: {
        Row: {
          category: string | null
          club_id: string | null
          club_name: string
          created_at: string | null
          created_by: string | null
          description: string | null
          end_time: string | null
          entry_type: string | null
          has_end_time: boolean | null
          id: string
          participation_type: string | null
          registered_count: number | null
          slots_capacity: number | null
          start_time: string
          tags: string[] | null
          time_display: string | null
          title: string
          updated_at: string | null
          venue: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          club_id?: string | null
          club_name: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          end_time?: string | null
          entry_type?: string | null
          has_end_time?: boolean | null
          id?: string
          participation_type?: string | null
          registered_count?: number | null
          slots_capacity?: number | null
          start_time: string
          tags?: string[] | null
          time_display?: string | null
          title: string
          updated_at?: string | null
          venue: string
        }
        Update: {
          category?: string | null
          club_id?: string | null
          club_name?: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          end_time?: string | null
          entry_type?: string | null
          has_end_time?: boolean | null
          id?: string
          participation_type?: string | null
          registered_count?: number | null
          slots_capacity?: number | null
          start_time?: string
          tags?: string[] | null
          time_display?: string | null
          title?: string
          updated_at?: string | null
          venue?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_events_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      campus_media: {
        Row: {
          album_category: string
          aspect_ratio: string | null
          created_at: string
          drive_file_id: string | null
          event_title: string
          file_size_bytes: number | null
          file_url: string
          id: string
          media_type: string
          mime_type: string | null
          storage_path: string | null
          storage_provider: string
          tags: string[] | null
          title: string
          uploaded_by: string | null
          views_count: number | null
        }
        ComputedFields: never
        Insert: {
          album_category: string
          aspect_ratio?: string | null
          created_at?: string
          drive_file_id?: string | null
          event_title: string
          file_size_bytes?: number | null
          file_url: string
          id?: string
          media_type: string
          mime_type?: string | null
          storage_path?: string | null
          storage_provider?: string
          tags?: string[] | null
          title: string
          uploaded_by?: string | null
          views_count?: number | null
        }
        Update: {
          album_category?: string
          aspect_ratio?: string | null
          created_at?: string
          drive_file_id?: string | null
          event_title?: string
          file_size_bytes?: number | null
          file_url?: string
          id?: string
          media_type?: string
          mime_type?: string | null
          storage_path?: string | null
          storage_provider?: string
          tags?: string[] | null
          title?: string
          uploaded_by?: string | null
          views_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "campus_media_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_media_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      campus_media_views: {
        Row: {
          first_viewed_at: string
          id: string
          last_viewed_at: string
          media_id: string
          view_count: number
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          first_viewed_at?: string
          id?: string
          last_viewed_at?: string
          media_id: string
          view_count?: number
          viewer_id: string
        }
        Update: {
          first_viewed_at?: string
          id?: string
          last_viewed_at?: string
          media_id?: string
          view_count?: number
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_media_views_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "campus_media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_media_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_media_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      campus_opportunities: {
        Row: {
          accepted_by: string | null
          apply_url: string
          created_at: string
          created_by: string | null
          deadline: string
          description: string
          id: string
          issuer: string
          liked_by: string[] | null
          likes_count: number
          participation_type: string | null
          reward: string
          status: string
          tags: string[] | null
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_by?: string | null
          apply_url: string
          created_at?: string
          created_by?: string | null
          deadline: string
          description: string
          id?: string
          issuer: string
          liked_by?: string[] | null
          likes_count?: number
          participation_type?: string | null
          reward?: string
          status?: string
          tags?: string[] | null
          title: string
          type?: string
          updated_at?: string
        }
        Update: {
          accepted_by?: string | null
          apply_url?: string
          created_at?: string
          created_by?: string | null
          deadline?: string
          description?: string
          id?: string
          issuer?: string
          liked_by?: string[] | null
          likes_count?: number
          participation_type?: string | null
          reward?: string
          status?: string
          tags?: string[] | null
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_opportunities_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_opportunities_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_opportunities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_opportunities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      campus_reports: {
        Row: {
          created_at: string
          description: string
          id: string
          priority: string
          reason: string
          reporter_email: string | null
          reporter_id: string | null
          reporter_name: string
          reporter_roll_no: string | null
          reporter_section: string | null
          resolution_notes: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          target_id: string
          target_issuer: string | null
          target_title: string
          target_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          priority?: string
          reason: string
          reporter_email?: string | null
          reporter_id?: string | null
          reporter_name: string
          reporter_roll_no?: string | null
          reporter_section?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          target_id: string
          target_issuer?: string | null
          target_title: string
          target_type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          priority?: string
          reason?: string
          reporter_email?: string | null
          reporter_id?: string | null
          reporter_name?: string
          reporter_roll_no?: string | null
          reporter_section?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          target_id?: string
          target_issuer?: string | null
          target_title?: string
          target_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_reports_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_reports_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      campus_showcases: {
        Row: {
          accepted_by: string | null
          category: string
          created_at: string
          created_by: string | null
          demo_url: string | null
          description: string
          github_url: string
          id: string
          liked_by: string[] | null
          stars: number
          status: string
          team: string
          tech_stack: string[] | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_by?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          demo_url?: string | null
          description: string
          github_url: string
          id?: string
          liked_by?: string[] | null
          stars?: number
          status?: string
          team: string
          tech_stack?: string[] | null
          title: string
          updated_at?: string
        }
        Update: {
          accepted_by?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          demo_url?: string | null
          description?: string
          github_url?: string
          id?: string
          liked_by?: string[] | null
          stars?: number
          status?: string
          team?: string
          tech_stack?: string[] | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_showcases_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_showcases_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_showcases_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campus_showcases_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      class_representatives: {
        Row: {
          assigned_by: string | null
          class_id: string
          created_at: string
          id: string
          role_title: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          class_id: string
          created_at?: string
          id?: string
          role_title?: string
          student_id: string
        }
        Update: {
          assigned_by?: string | null
          class_id?: string
          created_at?: string
          id?: string
          role_title?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_representatives_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_representatives_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_representatives_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_representatives_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_representatives_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          batch_label: string
          created_at: string
          current_semester: number
          current_year: number
          department: string
          faculty_advisor_id: string | null
          id: string
          section: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_label: string
          created_at?: string
          current_semester?: number
          current_year?: number
          department?: string
          faculty_advisor_id?: string | null
          id?: string
          section: string
          status?: string
          updated_at?: string
        }
        Update: {
          batch_label?: string
          created_at?: string
          current_semester?: number
          current_year?: number
          department?: string
          faculty_advisor_id?: string | null
          id?: string
          section?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "classes_faculty_advisor_id_fkey"
            columns: ["faculty_advisor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "classes_faculty_advisor_id_fkey"
            columns: ["faculty_advisor_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      club_memberships: {
        Row: {
          club_id: string
          id: string
          joined_at: string
          role: Database["public"]["Enums"]["club_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          id?: string
          joined_at?: string
          role?: Database["public"]["Enums"]["club_role"]
          user_id: string
        }
        Update: {
          club_id?: string
          id?: string
          joined_at?: string
          role?: Database["public"]["Enums"]["club_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_memberships_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      club_role_permissions: {
        Row: {
          club_id: string
          club_role: string
          permissions: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          club_id: string
          club_role: string
          permissions?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          club_id?: string
          club_role?: string
          permissions?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "club_role_permissions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_role_permissions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_role_permissions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          created_at: string
          description: string | null
          id: string
          logo_url: string | null
          name: string
          president_id: string | null
          slug: string
          tag: string | null
          vice_president_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          logo_url?: string | null
          name: string
          president_id?: string | null
          slug: string
          tag?: string | null
          vice_president_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          president_id?: string | null
          slug?: string
          tag?: string | null
          vice_president_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clubs_president_id_fkey"
            columns: ["president_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clubs_president_id_fkey"
            columns: ["president_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clubs_vice_president_id_fkey"
            columns: ["vice_president_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clubs_vice_president_id_fkey"
            columns: ["vice_president_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      compliance_forms: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          custom_tsv_payload: string | null
          deadline: string
          description: string | null
          form_type: string | null
          id: string
          is_pinned: boolean | null
          issuer_name: string
          prefill_url: string
          target_class_ids: string[] | null
          target_section: string
          title: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          custom_tsv_payload?: string | null
          deadline: string
          description?: string | null
          form_type?: string | null
          id?: string
          is_pinned?: boolean | null
          issuer_name: string
          prefill_url: string
          target_class_ids?: string[] | null
          target_section?: string
          title: string
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          custom_tsv_payload?: string | null
          deadline?: string
          description?: string | null
          form_type?: string | null
          id?: string
          is_pinned?: boolean | null
          issuer_name?: string
          prefill_url?: string
          target_class_ids?: string[] | null
          target_section?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "compliance_forms_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compliance_forms_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      dev_account_vault: {
        Row: {
          secret_payload: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          secret_payload: string
          updated_at?: string
          user_id: string
        }
        Update: {
          secret_payload?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      event_registrations: {
        Row: {
          attended_at: string | null
          checked_in_by: string | null
          event_id: string
          id: string
          notes: string | null
          pass_code: string
          registered_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attended_at?: string | null
          checked_in_by?: string | null
          event_id: string
          id?: string
          notes?: string | null
          pass_code: string
          registered_at?: string
          status?: string
          user_id: string
        }
        Update: {
          attended_at?: string | null
          checked_in_by?: string | null
          event_id?: string
          id?: string
          notes?: string | null
          pass_code?: string
          registered_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_registrations_checked_in_by_fkey"
            columns: ["checked_in_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_checked_in_by_fkey"
            columns: ["checked_in_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "campus_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_resources: {
        Row: {
          created_at: string | null
          created_by: string | null
          description: string | null
          id: string
          resource_type: string
          semester_target: string | null
          subject_tag: string
          title: string
          updated_at: string | null
          upvoted_by: string[] | null
          upvotes_count: number | null
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          resource_type: string
          semester_target?: string | null
          subject_tag: string
          title: string
          updated_at?: string | null
          upvoted_by?: string[] | null
          upvotes_count?: number | null
          url: string
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          id?: string
          resource_type?: string
          semester_target?: string | null
          subject_tag?: string
          title?: string
          updated_at?: string | null
          upvoted_by?: string[] | null
          upvotes_count?: number | null
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_resources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_resources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      loading_feed_config: {
        Row: {
          enable_world_news: boolean
          id: boolean
          news_topics: string[]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          enable_world_news?: boolean
          id?: boolean
          news_topics?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enable_world_news?: boolean
          id?: boolean
          news_topics?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loading_feed_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loading_feed_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      loading_highlights: {
        Row: {
          author_source: string | null
          category: string
          content: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_source?: string | null
          category: string
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          author_source?: string | null
          category?: string
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loading_highlights_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loading_highlights_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      media_events: {
        Row: {
          album_category: string
          banner_url: string | null
          closes_at: string | null
          created_at: string
          created_by: string | null
          description: string
          id: string
          is_open: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          album_category?: string
          banner_url?: string | null
          closes_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          is_open?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          album_category?: string
          banner_url?: string | null
          closes_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          is_open?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      media_season_config: {
        Row: {
          access_config: NonNullable<Json>
          active_event_name: string
          closing_date: string | null
          id: boolean
          is_open: boolean
          max_files_per_drop: number
          season_tagline: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          access_config?: NonNullable<Json>
          active_event_name?: string
          closing_date?: string | null
          id?: boolean
          is_open?: boolean
          max_files_per_drop?: number
          season_tagline?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          access_config?: NonNullable<Json>
          active_event_name?: string
          closing_date?: string | null
          id?: boolean
          is_open?: boolean
          max_files_per_drop?: number
          season_tagline?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "media_season_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_season_config_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      notices: {
        Row: {
          author_id: string | null
          circular_no: string | null
          club_id: string
          content: string
          created_at: string
          id: string
          is_pinned: boolean
          session_specs: NonNullable<Json>
          status: Database["public"]["Enums"]["post_status"]
          target_class_ids: string[] | null
          target_section: string
          title: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          circular_no?: string | null
          club_id: string
          content: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          session_specs?: NonNullable<Json>
          status?: Database["public"]["Enums"]["post_status"]
          target_class_ids?: string[] | null
          target_section?: string
          title: string
        }
        Update: {
          author_id?: string | null
          circular_no?: string | null
          club_id?: string
          content?: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          session_specs?: NonNullable<Json>
          status?: Database["public"]["Enums"]["post_status"]
          target_class_ids?: string[] | null
          target_section?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notices_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notices_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notices_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      opportunity_likes: {
        Row: {
          created_at: string
          id: string
          opportunity_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          opportunity_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          opportunity_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunity_likes_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "campus_opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunity_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      post_views: {
        Row: {
          first_viewed_at: string
          id: string
          last_viewed_at: string
          target_id: string
          target_type: string
          view_count: number
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          first_viewed_at?: string
          id?: string
          last_viewed_at?: string
          target_id: string
          target_type: string
          view_count?: number
          viewer_id: string
        }
        Update: {
          first_viewed_at?: string
          id?: string
          last_viewed_at?: string
          target_id?: string
          target_type?: string
          view_count?: number
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          aadhar_number: string | null
          avatar_url: string | null
          batch_year: string | null
          branch: string | null
          caste_name: string | null
          civic_status: string | null
          class_id: string | null
          college_name: string
          communication_address: string | null
          communication_pincode: string | null
          community_certificate_no: string | null
          community_name: string | null
          created_at: string
          custom_autofill_values: NonNullable<Json>
          department: string | null
          district: string | null
          dob: string | null
          email: string | null
          father_email: string | null
          father_first_name: string | null
          father_full_name: string | null
          father_last_name: string | null
          father_name: string | null
          father_phone: string | null
          full_name: string
          gender: string | null
          github_url: string | null
          grade10_block: string | null
          grade10_district: string | null
          grade10_school_name: string | null
          grade10_state: string | null
          grade10_year_of_passing: string | null
          grade11_block: string | null
          grade11_district: string | null
          grade11_school_name: string | null
          grade11_state: string | null
          grade11_year_of_passing: string | null
          grade12_block: string | null
          grade12_district: string | null
          grade12_school_name: string | null
          grade12_state: string | null
          grade12_year_of_passing: string | null
          grade7_block: string | null
          grade7_district: string | null
          grade7_school_name: string | null
          grade7_state: string | null
          grade7_year_of_passing: string | null
          grade8_block: string | null
          grade8_district: string | null
          grade8_school_name: string | null
          grade8_state: string | null
          grade8_year_of_passing: string | null
          grade9_block: string | null
          grade9_district: string | null
          grade9_school_name: string | null
          grade9_state: string | null
          grade9_year_of_passing: string | null
          id: string
          linkedin_url: string | null
          mother_email: string | null
          mother_first_name: string | null
          mother_full_name: string | null
          mother_last_name: string | null
          mother_name: string | null
          mother_phone: string | null
          mother_tongue: string | null
          nationality: string | null
          native_district: string | null
          nativity: string | null
          niat_id: string | null
          notification_preferences: NonNullable<Json>
          parent_annual_income: string | null
          parent_occupation: string | null
          permanent_address: string | null
          personal_email: string | null
          phone: string | null
          planning_educational_loan: string | null
          pmss_scholarship_eligible: string | null
          portfolio_url: string | null
          profile_pic_drive_url: string | null
          qualifying_exam: string | null
          register_no: string | null
          religion: string | null
          roll_no: string | null
          school_category: string | null
          school_civic_status: string | null
          section: string | null
          sign_pic_drive_url: string | null
          skills: string[]
          state: string | null
          student_first_name: string | null
          student_last_name: string | null
          studied_8_to_12_in_tn: string | null
          studied_rte_6_to_8_govt_9_to_12: string | null
          system_role: Database["public"]["Enums"]["system_role"]
          taluk: string | null
        }
        ComputedFields: never
        Insert: {
          aadhar_number?: string | null
          avatar_url?: string | null
          batch_year?: string | null
          branch?: string | null
          caste_name?: string | null
          civic_status?: string | null
          class_id?: string | null
          college_name?: string
          communication_address?: string | null
          communication_pincode?: string | null
          community_certificate_no?: string | null
          community_name?: string | null
          created_at?: string
          custom_autofill_values?: NonNullable<Json>
          department?: string | null
          district?: string | null
          dob?: string | null
          email?: string | null
          father_email?: string | null
          father_first_name?: string | null
          father_full_name?: string | null
          father_last_name?: string | null
          father_name?: string | null
          father_phone?: string | null
          full_name: string
          gender?: string | null
          github_url?: string | null
          grade10_block?: string | null
          grade10_district?: string | null
          grade10_school_name?: string | null
          grade10_state?: string | null
          grade10_year_of_passing?: string | null
          grade11_block?: string | null
          grade11_district?: string | null
          grade11_school_name?: string | null
          grade11_state?: string | null
          grade11_year_of_passing?: string | null
          grade12_block?: string | null
          grade12_district?: string | null
          grade12_school_name?: string | null
          grade12_state?: string | null
          grade12_year_of_passing?: string | null
          grade7_block?: string | null
          grade7_district?: string | null
          grade7_school_name?: string | null
          grade7_state?: string | null
          grade7_year_of_passing?: string | null
          grade8_block?: string | null
          grade8_district?: string | null
          grade8_school_name?: string | null
          grade8_state?: string | null
          grade8_year_of_passing?: string | null
          grade9_block?: string | null
          grade9_district?: string | null
          grade9_school_name?: string | null
          grade9_state?: string | null
          grade9_year_of_passing?: string | null
          id: string
          linkedin_url?: string | null
          mother_email?: string | null
          mother_first_name?: string | null
          mother_full_name?: string | null
          mother_last_name?: string | null
          mother_name?: string | null
          mother_phone?: string | null
          mother_tongue?: string | null
          nationality?: string | null
          native_district?: string | null
          nativity?: string | null
          niat_id?: string | null
          notification_preferences?: NonNullable<Json>
          parent_annual_income?: string | null
          parent_occupation?: string | null
          permanent_address?: string | null
          personal_email?: string | null
          phone?: string | null
          planning_educational_loan?: string | null
          pmss_scholarship_eligible?: string | null
          portfolio_url?: string | null
          profile_pic_drive_url?: string | null
          qualifying_exam?: string | null
          register_no?: string | null
          religion?: string | null
          roll_no?: string | null
          school_category?: string | null
          school_civic_status?: string | null
          section?: string | null
          sign_pic_drive_url?: string | null
          skills?: string[]
          state?: string | null
          student_first_name?: string | null
          student_last_name?: string | null
          studied_8_to_12_in_tn?: string | null
          studied_rte_6_to_8_govt_9_to_12?: string | null
          system_role?: Database["public"]["Enums"]["system_role"]
          taluk?: string | null
        }
        Update: {
          aadhar_number?: string | null
          avatar_url?: string | null
          batch_year?: string | null
          branch?: string | null
          caste_name?: string | null
          civic_status?: string | null
          class_id?: string | null
          college_name?: string
          communication_address?: string | null
          communication_pincode?: string | null
          community_certificate_no?: string | null
          community_name?: string | null
          created_at?: string
          custom_autofill_values?: NonNullable<Json>
          department?: string | null
          district?: string | null
          dob?: string | null
          email?: string | null
          father_email?: string | null
          father_first_name?: string | null
          father_full_name?: string | null
          father_last_name?: string | null
          father_name?: string | null
          father_phone?: string | null
          full_name?: string
          gender?: string | null
          github_url?: string | null
          grade10_block?: string | null
          grade10_district?: string | null
          grade10_school_name?: string | null
          grade10_state?: string | null
          grade10_year_of_passing?: string | null
          grade11_block?: string | null
          grade11_district?: string | null
          grade11_school_name?: string | null
          grade11_state?: string | null
          grade11_year_of_passing?: string | null
          grade12_block?: string | null
          grade12_district?: string | null
          grade12_school_name?: string | null
          grade12_state?: string | null
          grade12_year_of_passing?: string | null
          grade7_block?: string | null
          grade7_district?: string | null
          grade7_school_name?: string | null
          grade7_state?: string | null
          grade7_year_of_passing?: string | null
          grade8_block?: string | null
          grade8_district?: string | null
          grade8_school_name?: string | null
          grade8_state?: string | null
          grade8_year_of_passing?: string | null
          grade9_block?: string | null
          grade9_district?: string | null
          grade9_school_name?: string | null
          grade9_state?: string | null
          grade9_year_of_passing?: string | null
          id?: string
          linkedin_url?: string | null
          mother_email?: string | null
          mother_first_name?: string | null
          mother_full_name?: string | null
          mother_last_name?: string | null
          mother_name?: string | null
          mother_phone?: string | null
          mother_tongue?: string | null
          nationality?: string | null
          native_district?: string | null
          nativity?: string | null
          niat_id?: string | null
          notification_preferences?: NonNullable<Json>
          parent_annual_income?: string | null
          parent_occupation?: string | null
          permanent_address?: string | null
          personal_email?: string | null
          phone?: string | null
          planning_educational_loan?: string | null
          pmss_scholarship_eligible?: string | null
          portfolio_url?: string | null
          profile_pic_drive_url?: string | null
          qualifying_exam?: string | null
          register_no?: string | null
          religion?: string | null
          roll_no?: string | null
          school_category?: string | null
          school_civic_status?: string | null
          section?: string | null
          sign_pic_drive_url?: string | null
          skills?: string[]
          state?: string | null
          student_first_name?: string | null
          student_last_name?: string | null
          studied_8_to_12_in_tn?: string | null
          studied_rte_6_to_8_govt_9_to_12?: string | null
          system_role?: Database["public"]["Enums"]["system_role"]
          taluk?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          description: string | null
          is_system: boolean
          label: string
          permissions: NonNullable<Json>
          priority: number
          role_key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          is_system?: boolean
          label: string
          permissions?: NonNullable<Json>
          priority?: number
          role_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          description?: string | null
          is_system?: boolean
          label?: string
          permissions?: NonNullable<Json>
          priority?: number
          role_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      showcase_stars: {
        Row: {
          created_at: string
          id: string
          showcase_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          showcase_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          showcase_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "showcase_stars_showcase_id_fkey"
            columns: ["showcase_id"]
            isOneToOne: false
            referencedRelation: "campus_showcases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showcase_stars_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "showcase_stars_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      support_submission_identities: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          roll_no: string | null
          section: string | null
          submission_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name: string
          roll_no?: string | null
          section?: string | null
          submission_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          roll_no?: string | null
          section?: string | null
          submission_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_submission_identities_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: true
            referencedRelation: "support_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_submission_identities_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_submission_identities_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      support_submissions: {
        Row: {
          club_ids: string[]
          club_names: string[]
          created_at: string
          display_email: string | null
          display_name: string
          display_roll_no: string | null
          display_section: string | null
          id: string
          is_anonymous: boolean
          message: string
          public_submitter_id: string | null
          resolution_notes: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          subject: string | null
          submission_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_ids?: string[]
          club_names?: string[]
          created_at?: string
          display_email?: string | null
          display_name?: string
          display_roll_no?: string | null
          display_section?: string | null
          id?: string
          is_anonymous?: boolean
          message: string
          public_submitter_id?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          subject?: string | null
          submission_type: string
          updated_at?: string
        }
        Update: {
          club_ids?: string[]
          club_names?: string[]
          created_at?: string
          display_email?: string | null
          display_name?: string
          display_roll_no?: string | null
          display_section?: string | null
          id?: string
          is_anonymous?: boolean
          message?: string
          public_submitter_id?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          subject?: string | null
          submission_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_submissions_public_submitter_id_fkey"
            columns: ["public_submitter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_submissions_public_submitter_id_fkey"
            columns: ["public_submitter_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_submissions_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_submissions_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      system_audit_logs: {
        Row: {
          action_type: string
          actor_email: string | null
          actor_id: string | null
          actor_name: string
          actor_role: Database["public"]["Enums"]["system_role"]
          category: string
          created_at: string | null
          description: string
          id: string
          metadata: Json | null
        }
        ComputedFields: never
        Insert: {
          action_type: string
          actor_email?: string | null
          actor_id?: string | null
          actor_name: string
          actor_role?: Database["public"]["Enums"]["system_role"]
          category: string
          created_at?: string | null
          description: string
          id?: string
          metadata?: Json | null
        }
        Update: {
          action_type?: string
          actor_email?: string | null
          actor_id?: string | null
          actor_name?: string
          actor_role?: Database["public"]["Enums"]["system_role"]
          category?: string
          created_at?: string | null
          description?: string
          id?: string
          metadata?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "system_audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "system_audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      team_finder_posts: {
        Row: {
          author_id: string | null
          author_name: string
          author_role: string
          author_section: string | null
          created_at: string
          current_members: number
          description: string
          event: string
          id: string
          looking_for: string[] | null
          members: Json | null
          project_name: string
          slots_capacity: number | null
          source_id: string | null
          source_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name: string
          author_role?: string
          author_section?: string | null
          created_at?: string
          current_members?: number
          description: string
          event: string
          id?: string
          looking_for?: string[] | null
          members?: Json | null
          project_name: string
          slots_capacity?: number | null
          source_id?: string | null
          source_type?: string | null
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          author_name?: string
          author_role?: string
          author_section?: string | null
          created_at?: string
          current_members?: number
          description?: string
          event?: string
          id?: string
          looking_for?: string[] | null
          members?: Json | null
          project_name?: string
          slots_capacity?: number | null
          source_id?: string | null
          source_type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_finder_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_finder_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      team_join_requests: {
        Row: {
          applicant_id: string | null
          applicant_name: string
          applicant_roll_no: string | null
          applicant_section: string | null
          created_at: string
          id: string
          message: string | null
          post_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          applicant_id?: string | null
          applicant_name: string
          applicant_roll_no?: string | null
          applicant_section?: string | null
          created_at?: string
          id?: string
          message?: string | null
          post_id?: string | null
          status?: string
        }
        Update: {
          applicant_id?: string | null
          applicant_name?: string
          applicant_roll_no?: string | null
          applicant_section?: string | null
          created_at?: string
          id?: string
          message?: string | null
          post_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_join_requests_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_join_requests_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_join_requests_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "team_finder_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      team_post_members: {
        Row: {
          id: string
          joined_at: string
          post_id: string
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          post_id: string
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          post_id?: string
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_post_members_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "team_finder_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_post_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_post_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      team_post_messages: {
        Row: {
          created_at: string
          deleted_by_name: string | null
          deleted_by_role: string | null
          id: string
          is_deleted: boolean | null
          is_edited: boolean | null
          message: string
          post_id: string | null
          sender_id: string | null
          sender_name: string
          sender_role: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_by_name?: string | null
          deleted_by_role?: string | null
          id?: string
          is_deleted?: boolean | null
          is_edited?: boolean | null
          message: string
          post_id?: string | null
          sender_id?: string | null
          sender_name: string
          sender_role?: string
        }
        Update: {
          created_at?: string
          deleted_by_name?: string | null
          deleted_by_role?: string | null
          id?: string
          is_deleted?: boolean | null
          is_edited?: boolean | null
          message?: string
          post_id?: string | null
          sender_id?: string | null
          sender_name?: string
          sender_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_post_messages_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "team_finder_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_post_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_post_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      user_custom_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          id: string
          role_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role_key: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_custom_roles_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_custom_roles_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_custom_roles_role_key_fkey"
            columns: ["role_key"]
            isOneToOne: false
            referencedRelation: "role_permissions"
            referencedColumns: ["role_key"]
          },
          {
            foreignKeyName: "user_custom_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_custom_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      user_devices: {
        Row: {
          auth_session_id: string | null
          browser: string | null
          created_at: string
          device_name: string
          device_type: string
          id: string
          ip_address: string | null
          is_current: boolean
          last_active_at: string
          os: string | null
          revoked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth_session_id?: string | null
          browser?: string | null
          created_at?: string
          device_name: string
          device_type?: string
          id?: string
          ip_address?: string | null
          is_current?: boolean
          last_active_at?: string
          os?: string | null
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          auth_session_id?: string | null
          browser?: string | null
          created_at?: string
          device_name?: string
          device_type?: string
          id?: string
          ip_address?: string | null
          is_current?: boolean
          last_active_at?: string
          os?: string | null
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_devices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      user_fcm_tokens: {
        Row: {
          created_at: string
          device_type: string
          id: string
          last_used_at: string
          token: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_type?: string
          id?: string
          last_used_at?: string
          token: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          device_type?: string
          id?: string
          last_used_at?: string
          token?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_fcm_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_fcm_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      user_form_submissions: {
        Row: {
          form_id: string
          id: string
          submitted_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          form_id: string
          id?: string
          submitted_at?: string
          user_id: string
        }
        Update: {
          form_id?: string
          id?: string
          submitted_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_form_submissions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "compliance_forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_form_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_form_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profile_directory"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      public_profile_directory: {
        Row: {
          avatar_url: string | null
          class_id: string | null
          department: string | null
          full_name: string | null
          github_url: string | null
          id: string | null
          linkedin_url: string | null
          niat_id: string | null
          portfolio_url: string | null
          roll_no: string | null
          section: string | null
          skills: string[] | null
          system_role: Database["public"]["Enums"]["system_role"] | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          class_id?: string | null
          department?: string | null
          full_name?: string | null
          github_url?: string | null
          id?: string | null
          linkedin_url?: string | null
          niat_id?: string | null
          portfolio_url?: string | null
          roll_no?: string | null
          section?: string | null
          skills?: string[] | null
          system_role?: Database["public"]["Enums"]["system_role"] | null
        }
        Update: {
          avatar_url?: string | null
          class_id?: string | null
          department?: string | null
          full_name?: string | null
          github_url?: string | null
          id?: string | null
          linkedin_url?: string | null
          niat_id?: string | null
          portfolio_url?: string | null
          roll_no?: string | null
          section?: string | null
          skills?: string[] | null
          system_role?: Database["public"]["Enums"]["system_role"] | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_team_join_request: {
        Args: { p_request_id: string }
        Returns: Json
      }
      admin_create_account: {
        Args: {
          p_avatar_url?: string
          p_class_id?: string
          p_club_id?: string
          p_email: string
          p_full_name: string
          p_niat_id?: string
          p_password: string
          p_roll_no: string
          p_section: string
          p_system_role: string
        }
        Returns: string
      }
      admin_create_accounts_batch: { Args: { p_accounts: Json }; Returns: Json }
      admin_delete_account: { Args: { p_user_id: string }; Returns: boolean }
      admin_get_accounts: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          class_id: string
          club_id: string
          club_name: string
          club_role: string
          created_at: string
          email: string
          full_name: string
          id: string
          niat_id: string
          roll_no: string
          section: string
          system_role: Database["public"]["Enums"]["system_role"]
        }[]
      }
      admin_update_account: {
        Args: {
          p_avatar_url?: string
          p_class_id?: string
          p_club_id?: string
          p_full_name: string
          p_new_email?: string
          p_new_password?: string
          p_niat_id?: string
          p_roll_no: string
          p_section: string
          p_system_role: string
          p_user_id: string
        }
        Returns: boolean
      }
      admin_update_accounts_batch: { Args: { p_updates: Json }; Returns: Json }
      assign_user_custom_role: {
        Args: { p_role_key: string; p_user_id: string }
        Returns: boolean
      }
      authenticate_roll_no: {
        Args: { p_password: string; p_roll_no: string }
        Returns: Json
      }
      caller_has_permission: { Args: { p_perm: string }; Returns: boolean }
      can_manage_club_memberships: {
        Args: { check_club_id: string }
        Returns: boolean
      }
      can_manage_event_registrations: {
        Args: { p_event_id: string }
        Returns: boolean
      }
      can_manage_reports: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_view_post_analytics: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      clamp_permissions_for_tier: {
        Args: {
          p_caller_permissions: Json
          p_is_caller_developer?: boolean
          p_raw_permissions: Json
          p_target_priority: number
        }
        Returns: Json
      }
      create_custom_role: {
        Args: { p_description?: string; p_label: string; p_permissions?: Json }
        Returns: {
          description: string | null
          is_system: boolean
          label: string
          permissions: NonNullable<Json>
          priority: number
          role_key: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "role_permissions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_custom_role: { Args: { p_role_key: string }; Returns: boolean }
      get_caller_min_priority: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_classes_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          advisor_email: string
          advisor_name: string
          batch_label: string
          class_reps: Json
          created_at: string
          current_semester: number
          current_year: number
          department: string
          faculty_advisor_id: string
          id: string
          section: string
          status: string
          student_count: number
          updated_at: string
        }[]
      }
      get_email_by_roll_no: { Args: { p_roll_no: string }; Returns: string }
      get_my_section: { Args: Record<PropertyKey, never>; Returns: string }
      get_post_view_counts: {
        Args: { p_target_ids: string[]; p_target_type: string }
        Returns: {
          target_id: string
          total_views: number
          unique_viewers: number
        }[]
      }
      get_route_guard_context: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_user_effective_permissions: {
        Args: { check_user_id?: string }
        Returns: Json
      }
      get_user_min_priority: {
        Args: { check_user_id?: string }
        Returns: number
      }
      has_effective_permission: {
        Args: { check_user_id?: string; perm_key: string }
        Returns: boolean
      }
      has_media_hub_feature: {
        Args: { check_user_id?: string; p_feature: string }
        Returns: boolean
      }
      has_non_rep_permission: {
        Args: { check_user_id?: string; perm_key: string }
        Returns: boolean
      }
      increment_campus_media_views: {
        Args: { p_media_id: string }
        Returns: number
      }
      is_access_control_manager: {
        Args: { check_user_id?: string }
        Returns: boolean
      }
      is_advisory_manager: {
        Args: { check_user_id?: string }
        Returns: boolean
      }
      is_authorized_staff: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_campus_media_viewer_analyst: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_class_rep: { Args: { check_user_id?: string }; Returns: boolean }
      is_class_rep_for_class: {
        Args: { check_class_id: string; check_user_id?: string }
        Returns: boolean
      }
      is_class_rep_for_section: {
        Args: { check_section: string; check_user_id?: string }
        Returns: boolean
      }
      is_club_admin: {
        Args: { check_club_id: string; check_user_id?: string }
        Returns: boolean
      }
      is_developer: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_faculty: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_general_president: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_loading_highlights_manager: {
        Args: { check_user_id: string }
        Returns: boolean
      }
      is_media_club_president: {
        Args: { check_user_id?: string }
        Returns: boolean
      }
      is_media_hub_admin: { Args: { check_user_id?: string }; Returns: boolean }
      is_user_in_target_classes: {
        Args: { p_target_class_ids: string[]; p_user_id?: string }
        Returns: boolean
      }
      leave_team_squad: { Args: { p_post_id: string }; Returns: Json }
      log_audit_event: {
        Args: {
          p_action_type: string
          p_category: string
          p_description: string
          p_metadata?: Json
        }
        Returns: string
      }
      promote_class_academic_year: {
        Args: {
          p_class_id: string
          p_new_semester: number
          p_new_year: number
          p_status?: string
        }
        Returns: boolean
      }
      propagate_tier_ceilings: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      reassign_student_class: {
        Args: { p_student_id: string; p_target_class_id: string }
        Returns: boolean
      }
      recompute_user_club_system_role: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      record_post_view: {
        Args: { p_target_id: string; p_target_type: string }
        Returns: Json
      }
      register_current_device: {
        Args: {
          p_browser?: string
          p_device_id: string
          p_device_name: string
          p_device_type?: string
          p_os?: string
        }
        Returns: Json
      }
      register_for_campus_event: { Args: { p_event_id: string }; Returns: Json }
      reject_team_join_request: {
        Args: { p_request_id: string }
        Returns: {
          applicant_id: string | null
          applicant_name: string
          applicant_roll_no: string | null
          applicant_section: string | null
          created_at: string
          id: string
          message: string | null
          post_id: string | null
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "team_join_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      remove_my_fcm_token: { Args: { p_token: string }; Returns: undefined }
      remove_user_custom_role: {
        Args: { p_role_key: string; p_user_id: string }
        Returns: boolean
      }
      reorder_role_priorities: {
        Args: { p_ordered_keys: string[] }
        Returns: boolean
      }
      request_team_join: {
        Args: { p_message?: string; p_post_id: string }
        Returns: {
          applicant_id: string | null
          applicant_name: string
          applicant_roll_no: string | null
          applicant_section: string | null
          created_at: string
          id: string
          message: string | null
          post_id: string | null
          status: string
        }
        SetofOptions: {
          from: "*"
          to: "team_join_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reset_club_role_permissions: {
        Args: { p_club_id: string; p_club_role: string }
        Returns: boolean
      }
      respond_to_team_invitation: {
        Args: { p_accept: boolean; p_post_id: string }
        Returns: Json
      }
      revoke_other_device_sessions: {
        Args: { p_current_device_id: string }
        Returns: boolean
      }
      revoke_user_device: { Args: { p_device_id: string }; Returns: boolean }
      submit_help_support: {
        Args: {
          p_club_ids?: string[]
          p_is_anonymous?: boolean
          p_message?: string
          p_subject?: string
          p_submission_type: string
        }
        Returns: string
      }
      toggle_opportunity_like: {
        Args: { p_opportunity_id: string }
        Returns: Json
      }
      toggle_resource_upvote: { Args: { p_resource_id: string }; Returns: Json }
      toggle_showcase_star: { Args: { p_showcase_id: string }; Returns: Json }
      update_club_role_permissions: {
        Args: { p_club_id: string; p_club_role: string; p_permissions: Json }
        Returns: {
          club_id: string
          club_role: string
          permissions: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "club_role_permissions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_custom_role_details: {
        Args: { p_description?: string; p_label?: string; p_role_key: string }
        Returns: {
          description: string | null
          is_system: boolean
          label: string
          permissions: NonNullable<Json>
          priority: number
          role_key: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "role_permissions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_media_hub_access_config: {
        Args: { p_access_config: Json }
        Returns: {
          access_config: NonNullable<Json>
          active_event_name: string
          closing_date: string | null
          id: boolean
          is_open: boolean
          max_files_per_drop: number
          season_tagline: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "media_season_config"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_role_permissions: {
        Args: { p_permissions: Json; p_role_key: string }
        Returns: {
          description: string | null
          is_system: boolean
          label: string
          permissions: NonNullable<Json>
          priority: number
          role_key: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "role_permissions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      upsert_my_fcm_token: {
        Args: { p_device_type?: string; p_token: string; p_user_agent?: string }
        Returns: undefined
      }
      verify_event_pass_checkin: {
        Args: { p_event_id: string; p_pass_payload: string }
        Returns: Json
      }
    }
    Enums: {
      club_role: "member" | "core_lead" | "vice_president" | "president"
      form_status: "pending" | "submitted"
      post_status:
        | "pending_general_review"
        | "pending_faculty_review"
        | "published"
        | "archived"
      system_role:
        | "student"
        | "faculty"
        | "developer"
        | "president"
        | "vice_president"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      club_role: ["member", "core_lead", "vice_president", "president"],
      form_status: ["pending", "submitted"],
      post_status: [
        "pending_general_review",
        "pending_faculty_review",
        "published",
        "archived",
      ],
      system_role: [
        "student",
        "faculty",
        "developer",
        "president",
        "vice_president",
      ],
    },
  },
} as const

export type Profile = Tables<"profiles">
export type ProfileInsert = TablesInsert<"profiles">
export type ProfileUpdate = TablesUpdate<"profiles">

export type Class = Tables<"classes">
export type ClassInsert = TablesInsert<"classes">
export type ClassUpdate = TablesUpdate<"classes">

export type ClassRepresentative = Tables<"class_representatives">
export type ClassRepresentativeInsert = TablesInsert<"class_representatives">
export type ClassRepresentativeUpdate = TablesUpdate<"class_representatives">

export interface ClassRepOverview {
  id: string
  student_id: string
  student_name: string
  student_roll_no: string | null
  role_title: string
}

export interface ClassOverview {
  id: string
  department: string
  batch_label: string
  section: string
  current_year: number
  current_semester: number
  status: 'active' | 'graduated' | string
  faculty_advisor_id: string | null
  advisor_name: string | null
  advisor_email: string | null
  student_count: number
  class_reps: ClassRepOverview[]
  created_at: string
  updated_at: string
}

export type Club = Tables<"clubs">
export type ClubInsert = TablesInsert<"clubs">
export type ClubUpdate = TablesUpdate<"clubs">

export type ClubMembership = Tables<"club_memberships">
export type ClubMembershipInsert = TablesInsert<"club_memberships">
export type ClubMembershipUpdate = TablesUpdate<"club_memberships">

export type NoticeRow = Tables<"notices">
export type NoticeInsert = TablesInsert<"notices">
export type NoticeUpdate = TablesUpdate<"notices">

export type ComplianceFormRow = Tables<"compliance_forms">
export type ComplianceFormInsert = TablesInsert<"compliance_forms">
export type ComplianceFormUpdate = TablesUpdate<"compliance_forms">

export type UserFormSubmission = Tables<"user_form_submissions">
export type UserFormSubmissionInsert = TablesInsert<"user_form_submissions">
export type UserFormSubmissionUpdate = TablesUpdate<"user_form_submissions">

export type SystemAuditLogRow = Tables<"system_audit_logs">
export type SystemAuditLogInsert = TablesInsert<"system_audit_logs">
export type SystemAuditLogUpdate = TablesUpdate<"system_audit_logs">

export type CampusEventRow = Tables<"campus_events">
export type CampusEventInsert = TablesInsert<"campus_events">
export type CampusEventUpdate = TablesUpdate<"campus_events">

export type CampusOpportunityRow = Tables<"campus_opportunities">
export type CampusOpportunityInsert = TablesInsert<"campus_opportunities">
export type CampusOpportunityUpdate = TablesUpdate<"campus_opportunities">

export type LearningResourceRow = Tables<"learning_resources">
export type LearningResourceInsert = TablesInsert<"learning_resources">
export type LearningResourceUpdate = TablesUpdate<"learning_resources">

export type CampusShowcaseRow = Tables<"campus_showcases">
export type CampusShowcaseInsert = TablesInsert<"campus_showcases">
export type CampusShowcaseUpdate = TablesUpdate<"campus_showcases">

export type CampusReportRow = Tables<"campus_reports">
export type CampusReportInsert = TablesInsert<"campus_reports">
export type CampusReportUpdate = TablesUpdate<"campus_reports">

export type TeamFinderPostRow = Tables<"team_finder_posts">
export type TeamFinderPostInsert = TablesInsert<"team_finder_posts">
export type TeamFinderPostUpdate = TablesUpdate<"team_finder_posts">

export type TeamJoinRequestRow = Tables<"team_join_requests">
export type TeamJoinRequestInsert = TablesInsert<"team_join_requests">
export type TeamJoinRequestUpdate = TablesUpdate<"team_join_requests">

export type TeamPostMemberRow = Tables<"team_post_members">
export type TeamPostMemberInsert = TablesInsert<"team_post_members">
export type TeamPostMemberUpdate = TablesUpdate<"team_post_members">

export type TeamPostMessageRow = Tables<"team_post_messages">
export type TeamPostMessageInsert = TablesInsert<"team_post_messages">
export type TeamPostMessageUpdate = TablesUpdate<"team_post_messages">

export type ShowcaseStarRow = Tables<"showcase_stars">
export type OpportunityLikeRow = Tables<"opportunity_likes">
export type UserDeviceRow = Tables<"user_devices">
export type UserDeviceInsert = TablesInsert<"user_devices">
export type UserDeviceUpdate = TablesUpdate<"user_devices">

export type UserFcmTokenRow = Tables<"user_fcm_tokens">
export type UserFcmTokenInsert = TablesInsert<"user_fcm_tokens">
export type UserFcmTokenUpdate = TablesUpdate<"user_fcm_tokens">

export type RolePermissionRow = Tables<"role_permissions">
export type RolePermissionInsert = TablesInsert<"role_permissions">
export type RolePermissionUpdate = TablesUpdate<"role_permissions">

export type CampusMediaRow = Tables<"campus_media">
export type CampusMediaInsert = TablesInsert<"campus_media">
export type CampusMediaUpdate = TablesUpdate<"campus_media">

export type CampusMediaViewRow = Tables<"campus_media_views">
export type CampusMediaViewInsert = TablesInsert<"campus_media_views">
export type CampusMediaViewUpdate = TablesUpdate<"campus_media_views">

export type PostViewRow = Tables<"post_views">
export type PostViewInsert = TablesInsert<"post_views">
export type PostViewUpdate = TablesUpdate<"post_views">

export type MediaSeasonConfigRow = Tables<"media_season_config">
export type MediaSeasonConfigInsert = TablesInsert<"media_season_config">
export type MediaSeasonConfigUpdate = TablesUpdate<"media_season_config">

export type UserSection = string
export type SystemRole = Enums<"system_role">
export type ClubRole = Enums<"club_role">
export type TargetAudience = string
export type PostStatus = Enums<"post_status">
export type FormStatus = Enums<"form_status">
export type AutofillSchemaConfigRow = Tables<"autofill_schema_config">
export type AutofillSchemaConfigInsert = TablesInsert<"autofill_schema_config">
export type AutofillSchemaConfigUpdate = TablesUpdate<"autofill_schema_config">