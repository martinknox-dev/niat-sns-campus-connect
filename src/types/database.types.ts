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
      campus_reports: {
        Row: {
          id: string
          reporter_id: string | null
          reporter_name: string
          reporter_email: string | null
          reporter_roll_no: string | null
          reporter_section: string | null
          target_type: string
          target_id: string
          target_title: string
          target_issuer: string | null
          reason: string
          description: string
          status: string
          priority: string
          resolution_notes: string | null
          resolved_by: string | null
          resolved_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          reporter_id?: string | null
          reporter_name: string
          reporter_email?: string | null
          reporter_roll_no?: string | null
          reporter_section?: string | null
          target_type: string
          target_id: string
          target_title: string
          target_issuer?: string | null
          reason: string
          description: string
          status?: string
          priority?: string
          resolution_notes?: string | null
          resolved_by?: string | null
          resolved_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          reporter_id?: string | null
          reporter_name?: string
          reporter_email?: string | null
          reporter_roll_no?: string | null
          reporter_section?: string | null
          target_type?: string
          target_id?: string
          target_title?: string
          target_issuer?: string | null
          reason?: string
          description?: string
          status?: string
          priority?: string
          resolution_notes?: string | null
          resolved_by?: string | null
          resolved_at?: string | null
          created_at?: string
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
            foreignKeyName: "campus_reports_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      }
      campus_opportunities: {
        Row: {
          id: string
          title: string
          issuer: string
          type: string
          reward: string
          deadline: string
          description: string
          tags: string[]
          apply_url: string
          status: string
          likes_count: number
          liked_by: string[]
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          title: string
          issuer: string
          type?: string
          reward?: string
          deadline: string
          description: string
          tags?: string[]
          apply_url: string
          status?: string
          likes_count?: number
          liked_by?: string[]
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          title?: string
          issuer?: string
          type?: string
          reward?: string
          deadline?: string
          description?: string
          tags?: string[]
          apply_url?: string
          status?: string
          likes_count?: number
          liked_by?: string[]
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_opportunities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      }
      campus_showcases: {
        Row: {
          id: string
          title: string
          team: string
          category: string
          description: string
          tech_stack: string[]
          github_url: string
          demo_url: string | null
          stars: number
          liked_by: string[]
          status: string
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          title: string
          team: string
          category?: string
          description: string
          tech_stack?: string[]
          github_url: string
          demo_url?: string | null
          stars?: number
          liked_by?: string[]
          status?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          title?: string
          team?: string
          category?: string
          description?: string
          tech_stack?: string[]
          github_url?: string
          demo_url?: string | null
          stars?: number
          liked_by?: string[]
          status?: string
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_showcases_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      }
      team_finder_posts: {
        Row: {
          id: string
          project_name: string
          event: string
          description: string
          looking_for: string[]
          current_members: number
          slots_capacity: number | null
          members: Json
          author_id: string | null
          author_name: string
          author_role: string
          author_section: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_name: string
          event: string
          description: string
          looking_for?: string[]
          current_members?: number
          slots_capacity?: number | null
          members?: Json
          author_id?: string | null
          author_name: string
          author_role?: string
          author_section?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          project_name?: string
          event?: string
          description?: string
          looking_for?: string[]
          current_members?: number
          slots_capacity?: number | null
          members?: Json
          author_id?: string | null
          author_name?: string
          author_role?: string
          author_section?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_finder_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      }
      team_join_requests: {
        Row: {
          id: string
          post_id: string
          applicant_id: string
          applicant_name: string
          applicant_roll_no: string | null
          applicant_section: string | null
          message: string | null
          status: string
          created_at: string
        }
        Insert: {
          id?: string
          post_id: string
          applicant_id: string
          applicant_name: string
          applicant_roll_no?: string | null
          applicant_section?: string | null
          message?: string | null
          status?: string
          created_at?: string
        }
        Update: {
          id?: string
          post_id?: string
          applicant_id?: string
          applicant_name?: string
          applicant_roll_no?: string | null
          applicant_section?: string | null
          message?: string | null
          status?: string
          created_at?: string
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
            foreignKeyName: "team_join_requests_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "team_finder_posts"
            referencedColumns: ["id"]
          }
        ]
      }
      team_post_messages: {
        Row: {
          id: string
          post_id: string
          sender_id: string
          sender_name: string
          sender_role: string
          message: string
          created_at: string
          is_deleted: boolean
          deleted_by_name: string | null
          deleted_by_role: string | null
          is_edited: boolean
        }
        Insert: {
          id?: string
          post_id: string
          sender_id: string
          sender_name: string
          sender_role?: string
          message: string
          created_at?: string
          is_deleted?: boolean
          deleted_by_name?: string | null
          deleted_by_role?: string | null
          is_edited?: boolean
        }
        Update: {
          id?: string
          post_id?: string
          sender_id?: string
          sender_name?: string
          sender_role?: string
          message?: string
          created_at?: string
          is_deleted?: boolean
          deleted_by_name?: string | null
          deleted_by_role?: string | null
          is_edited?: boolean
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
          }
        ]
      }
      campus_events: {
        Row: {
          id: string
          title: string
          club_name: string
          venue: string
          start_time: string
          end_time: string | null
          has_end_time: boolean
          time_display: string | null
          slots_capacity: number | null
          registered_count: number
          entry_type: string
          description: string | null
          category: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          title: string
          club_name: string
          venue: string
          start_time: string
          end_time?: string | null
          has_end_time?: boolean
          time_display?: string | null
          slots_capacity?: number | null
          registered_count?: number
          entry_type?: string
          description?: string | null
          category?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          title?: string
          club_name?: string
          venue?: string
          start_time?: string
          end_time?: string | null
          has_end_time?: boolean
          time_display?: string | null
          slots_capacity?: number | null
          registered_count?: number
          entry_type?: string
          description?: string | null
          category?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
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
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          created_at: string
          description: string | null
          faculty_advisor_id: string | null
          id: string
          logo_url: string | null
          name: string
          president_id: string | null
          slug: string
          tag: string | null
          vice_president_id: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          faculty_advisor_id?: string | null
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
          faculty_advisor_id?: string | null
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
            foreignKeyName: "clubs_faculty_advisor_id_fkey"
            columns: ["faculty_advisor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clubs_president_id_fkey"
            columns: ["president_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clubs_vice_president_id_fkey"
            columns: ["vice_president_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      compliance_forms: {
        Row: {
          category: string | null
          created_at: string
          custom_tsv_payload: string | null
          deadline: string
          description: string | null
          form_type: string | null
          id: string
          issuer_name: string
          prefill_url: string
          target_section: Database["public"]["Enums"]["target_audience"]
          title: string
          is_pinned: boolean | null
        }
        Insert: {
          category?: string | null
          created_at?: string
          custom_tsv_payload?: string | null
          deadline: string
          description?: string | null
          form_type?: string | null
          id?: string
          issuer_name: string
          prefill_url: string
          target_section?: Database["public"]["Enums"]["target_audience"]
          title: string
          is_pinned?: boolean | null
        }
        Update: {
          category?: string | null
          created_at?: string
          custom_tsv_payload?: string | null
          deadline?: string
          description?: string | null
          form_type?: string | null
          id?: string
          issuer_name?: string
          prefill_url?: string
          target_section?: Database["public"]["Enums"]["target_audience"]
          title?: string
          is_pinned?: boolean | null
        }
        Relationships: []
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
          session_specs: Json
          status: Database["public"]["Enums"]["post_status"]
          target_section: Database["public"]["Enums"]["target_audience"]
          title: string
        }
        Insert: {
          author_id?: string | null
          circular_no?: string | null
          club_id: string
          content: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          session_specs?: Json
          status?: Database["public"]["Enums"]["post_status"]
          target_section?: Database["public"]["Enums"]["target_audience"]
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
          session_specs?: Json
          status?: Database["public"]["Enums"]["post_status"]
          target_section?: Database["public"]["Enums"]["target_audience"]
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
            foreignKeyName: "notices_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string
          id: string
          roll_no: string | null
          section: Database["public"]["Enums"]["user_section"] | null
          system_role: Database["public"]["Enums"]["system_role"]
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name: string
          id: string
          roll_no?: string | null
          section?: Database["public"]["Enums"]["user_section"] | null
          system_role?: Database["public"]["Enums"]["system_role"]
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          id?: string
          roll_no?: string | null
          section?: Database["public"]["Enums"]["user_section"] | null
          system_role?: Database["public"]["Enums"]["system_role"]
        }
        Relationships: []
      }
      system_audit_logs: {
        Row: {
          action_type: string
          actor_email: string | null
          actor_id: string | null
          actor_name: string
          actor_role: Database["public"]["Enums"]["system_role"]
          category: string
          created_at: string
          description: string
          id: string
          metadata: Json
        }
        Insert: {
          action_type: string
          actor_email?: string | null
          actor_id?: string | null
          actor_name: string
          actor_role?: Database["public"]["Enums"]["system_role"]
          category: string
          created_at?: string
          description: string
          id?: string
          metadata?: Json
        }
        Update: {
          action_type?: string
          actor_email?: string | null
          actor_id?: string | null
          actor_name?: string
          actor_role?: Database["public"]["Enums"]["system_role"]
          category?: string
          created_at?: string
          description?: string
          id?: string
          metadata?: Json
        }
        Relationships: [
          {
            foreignKeyName: "system_audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_create_account: {
        Args: {
          p_avatar_url?: string | null
          p_club_id?: string | null
          p_email: string
          p_full_name: string
          p_password: string
          p_roll_no?: string | null
          p_section?: string | null
          p_system_role?: string
        }
        Returns: string
      }
      admin_delete_account: {
        Args: {
          p_user_id: string
        }
        Returns: boolean
      }
      admin_get_accounts: {
        Args: never
        Returns: {
          avatar_url: string | null
          club_id: string | null
          club_name: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          roll_no: string | null
          section: Database["public"]["Enums"]["user_section"] | null
          system_role: Database["public"]["Enums"]["system_role"]
        }[]
      }
      admin_update_account: {
        Args: {
          p_avatar_url?: string | null
          p_club_id?: string | null
          p_full_name: string
          p_new_email?: string | null
          p_new_password?: string | null
          p_roll_no?: string | null
          p_section?: string | null
          p_system_role?: string
          p_user_id: string
        }
        Returns: boolean
      }
      get_email_by_roll_no: { Args: { p_roll_no: string }; Returns: string }
      get_my_section: {
        Args: never
        Returns: Database["public"]["Enums"]["user_section"]
      }
      is_club_admin: {
        Args: { check_club_id: string; check_user_id?: string }
        Returns: boolean
      }
      is_club_advisor: {
        Args: { check_club_id: string; check_user_id?: string }
        Returns: boolean
      }
      is_developer: { Args: never; Returns: boolean }
      log_audit_event: {
        Args: {
          p_action_type: string
          p_category: string
          p_description: string
          p_metadata?: Json
        }
        Returns: string
      }
    }
    Enums: {
      club_role: "member" | "core_lead" | "vice_president" | "president"
      form_status: "pending" | "submitted"
      post_status: "pending_general_review" | "pending_faculty_review" | "published" | "archived"
      system_role: "student" | "faculty" | "developer" | "president" | "vice_president"
      target_audience: "ALL" | "A" | "B"
      user_section: "A" | "B"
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
      target_audience: ["ALL", "A", "B"],
      user_section: ["A", "B"],
    },
  },
} as const

// Convenience table & enum helper types
export type Profile = Tables<"profiles">
export type ProfileInsert = TablesInsert<"profiles">
export type ProfileUpdate = TablesUpdate<"profiles">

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

export type UserSection = Enums<"user_section">
export type SystemRole = Enums<"system_role">
export type ClubRole = Enums<"club_role">
export type TargetAudience = Enums<"target_audience">
export type PostStatus = Enums<"post_status">
export type FormStatus = Enums<"form_status">
