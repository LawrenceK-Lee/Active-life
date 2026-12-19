export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      access_code_redemptions: {
        Row: {
          code: string;
          redeemed_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          redeemed_at?: string;
          user_id: string;
        };
        Update: {
          code?: string;
          redeemed_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'access_code_redemptions_code_fkey';
            columns: ['code'];
            isOneToOne: false;
            referencedRelation: 'access_codes';
            referencedColumns: ['code'];
          },
        ];
      };
      access_codes: {
        Row: {
          code: string;
          created_at: string;
          expires_at: string | null;
          grant_days: number | null;
          max_uses: number | null;
          note: string | null;
          uses: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          expires_at?: string | null;
          grant_days?: number | null;
          max_uses?: number | null;
          note?: string | null;
          uses?: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          expires_at?: string | null;
          grant_days?: number | null;
          max_uses?: number | null;
          note?: string | null;
          uses?: number;
        };
        Relationships: [];
      };
      cycle_days: {
        Row: {
          created_at: string;
          date: string;
          flow: string;
          id: string;
          moods: string[];
          notes: string | null;
          symptoms: string[];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          date: string;
          flow?: string;
          id?: string;
          moods?: string[];
          notes?: string | null;
          symptoms?: string[];
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          date?: string;
          flow?: string;
          id?: string;
          moods?: string[];
          notes?: string | null;
          symptoms?: string[];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      entitlements: {
        Row: {
          created_at: string;
          expires_at: string | null;
          id: string;
          note: string | null;
          revoked_at: string | null;
          source: string;
          starts_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          note?: string | null;
          revoked_at?: string | null;
          source: string;
          starts_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          note?: string | null;
          revoked_at?: string | null;
          source?: string;
          starts_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      exercises: {
        Row: {
          category: string | null;
          common_mistakes: string[];
          created_at: string;
          equipment: string | null;
          force: string | null;
          form_cues: string[];
          id: string;
          illustration_credit: string | null;
          illustration_end: string | null;
          illustration_start: string | null;
          image_end: string | null;
          image_start: string | null;
          instructions: string[];
          level: string | null;
          measure: string;
          mechanic: string | null;
          name: string;
          primary_muscles: string[];
          secondary_muscles: string[];
          slug: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category?: string | null;
          common_mistakes?: string[];
          created_at?: string;
          equipment?: string | null;
          force?: string | null;
          form_cues?: string[];
          id?: string;
          illustration_credit?: string | null;
          illustration_end?: string | null;
          illustration_start?: string | null;
          image_end?: string | null;
          image_start?: string | null;
          instructions?: string[];
          level?: string | null;
          measure?: string;
          mechanic?: string | null;
          name: string;
          primary_muscles?: string[];
          secondary_muscles?: string[];
          slug: string;
          updated_at?: string;
        };
        Update: {
          category?: string | null;
          common_mistakes?: string[];
          created_at?: string;
          equipment?: string | null;
          force?: string | null;
          form_cues?: string[];
          id?: string;
          illustration_credit?: string | null;
          illustration_end?: string | null;
          illustration_start?: string | null;
          image_end?: string | null;
          image_start?: string | null;
          instructions?: string[];
          level?: string | null;
          measure?: string;
          mechanic?: string | null;
          name?: string;
          primary_muscles?: string[];
          secondary_muscles?: string[];
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      foods_cache: {
        Row: {
          country: string | null;
          created_at: string;
          id: string;
          name: string;
          nutrients: NonNullable<Json>;
          portions: NonNullable<Json>;
          provider: string;
          provider_food_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          country?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          nutrients?: NonNullable<Json>;
          portions?: NonNullable<Json>;
          provider: string;
          provider_food_id: string;
          updated_at?: string;
        };
        Update: {
          country?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          nutrients?: NonNullable<Json>;
          portions?: NonNullable<Json>;
          provider?: string;
          provider_food_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      meal_plan_items: {
        Row: {
          created_at: string;
          custom_nutrients: Json | null;
          custom_text: string | null;
          id: string;
          pinned: boolean;
          plan_id: string;
          recipe_id: string | null;
          servings: number;
          slot: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          custom_nutrients?: Json | null;
          custom_text?: string | null;
          id?: string;
          pinned?: boolean;
          plan_id: string;
          recipe_id?: string | null;
          servings?: number;
          slot: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          custom_nutrients?: Json | null;
          custom_text?: string | null;
          id?: string;
          pinned?: boolean;
          plan_id?: string;
          recipe_id?: string | null;
          servings?: number;
          slot?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'meal_plan_items_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'meal_plans';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'meal_plan_items_recipe_id_fkey';
            columns: ['recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipes';
            referencedColumns: ['id'];
          },
        ];
      };
      meal_plans: {
        Row: {
          created_at: string;
          date: string;
          finalised_at: string | null;
          id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          date: string;
          finalised_at?: string | null;
          id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          date?: string;
          finalised_at?: string | null;
          id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      partner_links: {
        Row: {
          accepted_at: string | null;
          created_at: string;
          expires_at: string;
          id: string;
          invite_code: string;
          invitee_id: string | null;
          inviter_id: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          invite_code?: string;
          invitee_id?: string | null;
          inviter_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          invite_code?: string;
          invitee_id?: string | null;
          inviter_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          active_program_id: string | null;
          active_program_started_on: string | null;
          activity_level: string | null;
          birth_year: number | null;
          country: string | null;
          created_at: string;
          cycle_tracking: boolean;
          diet_flags: string[];
          display_name: string | null;
          goal: string | null;
          height_cm: number | null;
          id: string;
          include_warmup: boolean;
          onboarded_at: string | null;
          sex: string | null;
          share_cycle: boolean;
          share_recipes: boolean;
          show_macros: boolean;
          show_partner_cycle: boolean;
          theme_id: string;
          theme_mode: string;
          training_days_per_week: number | null;
          training_equipment: string;
          training_level: string;
          updated_at: string;
          username: string | null;
          weight_kg: number | null;
        };
        ComputedFields: never;
        Insert: {
          active_program_id?: string | null;
          active_program_started_on?: string | null;
          activity_level?: string | null;
          birth_year?: number | null;
          country?: string | null;
          created_at?: string;
          cycle_tracking?: boolean;
          diet_flags?: string[];
          display_name?: string | null;
          goal?: string | null;
          height_cm?: number | null;
          id: string;
          include_warmup?: boolean;
          onboarded_at?: string | null;
          sex?: string | null;
          share_cycle?: boolean;
          share_recipes?: boolean;
          show_macros?: boolean;
          show_partner_cycle?: boolean;
          theme_id?: string;
          theme_mode?: string;
          training_days_per_week?: number | null;
          training_equipment?: string;
          training_level?: string;
          updated_at?: string;
          username?: string | null;
          weight_kg?: number | null;
        };
        Update: {
          active_program_id?: string | null;
          active_program_started_on?: string | null;
          activity_level?: string | null;
          birth_year?: number | null;
          country?: string | null;
          created_at?: string;
          cycle_tracking?: boolean;
          diet_flags?: string[];
          display_name?: string | null;
          goal?: string | null;
          height_cm?: number | null;
          id?: string;
          include_warmup?: boolean;
          onboarded_at?: string | null;
          sex?: string | null;
          share_cycle?: boolean;
          share_recipes?: boolean;
          show_macros?: boolean;
          show_partner_cycle?: boolean;
          theme_id?: string;
          theme_mode?: string;
          training_days_per_week?: number | null;
          training_equipment?: string;
          training_level?: string;
          updated_at?: string;
          username?: string | null;
          weight_kg?: number | null;
        };
        Relationships: [];
      };
      recipe_ingredients: {
        Row: {
          created_at: string;
          food_ref: string | null;
          grams: number | null;
          id: string;
          name: string;
          nutrients: Json | null;
          position: number;
          qty: number | null;
          recipe_id: string;
          unit: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          food_ref?: string | null;
          grams?: number | null;
          id?: string;
          name: string;
          nutrients?: Json | null;
          position?: number;
          qty?: number | null;
          recipe_id: string;
          unit?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          food_ref?: string | null;
          grams?: number | null;
          id?: string;
          name?: string;
          nutrients?: Json | null;
          position?: number;
          qty?: number | null;
          recipe_id?: string;
          unit?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recipe_ingredients_recipe_id_fkey';
            columns: ['recipe_id'];
            isOneToOne: false;
            referencedRelation: 'recipes';
            referencedColumns: ['id'];
          },
        ];
      };
      recipes: {
        Row: {
          cook_min: number | null;
          created_at: string;
          id: string;
          image_url: string | null;
          instructions: string | null;
          manual_override: boolean;
          meal_types: string[];
          nutrients_per_serving: Json | null;
          owner_id: string;
          prep_min: number | null;
          servings: number;
          tags: string[];
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cook_min?: number | null;
          created_at?: string;
          id?: string;
          image_url?: string | null;
          instructions?: string | null;
          manual_override?: boolean;
          meal_types?: string[];
          nutrients_per_serving?: Json | null;
          owner_id?: string;
          prep_min?: number | null;
          servings?: number;
          tags?: string[];
          title: string;
          updated_at?: string;
        };
        Update: {
          cook_min?: number | null;
          created_at?: string;
          id?: string;
          image_url?: string | null;
          instructions?: string | null;
          manual_override?: boolean;
          meal_types?: string[];
          nutrients_per_serving?: Json | null;
          owner_id?: string;
          prep_min?: number | null;
          servings?: number;
          tags?: string[];
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      routine_exercises: {
        Row: {
          created_at: string;
          exercise_id: string;
          id: string;
          position: number;
          rest_seconds: number | null;
          routine_id: string;
          target_reps: number | null;
          target_seconds: number | null;
          target_sets: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          exercise_id: string;
          id?: string;
          position?: number;
          rest_seconds?: number | null;
          routine_id: string;
          target_reps?: number | null;
          target_seconds?: number | null;
          target_sets?: number | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          exercise_id?: string;
          id?: string;
          position?: number;
          rest_seconds?: number | null;
          routine_id?: string;
          target_reps?: number | null;
          target_seconds?: number | null;
          target_sets?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'routine_exercises_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercises';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'routine_exercises_routine_id_fkey';
            columns: ['routine_id'];
            isOneToOne: false;
            referencedRelation: 'routines';
            referencedColumns: ['id'];
          },
        ];
      };
      routines: {
        Row: {
          created_at: string;
          day_label: string | null;
          id: string;
          name: string;
          source: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          day_label?: string | null;
          id?: string;
          name: string;
          source?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          day_label?: string | null;
          id?: string;
          name?: string;
          source?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      tags: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          name: string;
          owner_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          kind?: string;
          name: string;
          owner_id?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          name?: string;
          owner_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      workout_sessions: {
        Row: {
          created_at: string;
          date: string;
          finished_at: string | null;
          id: string;
          notes: string | null;
          routine_id: string | null;
          started_at: string;
          title: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          date?: string;
          finished_at?: string | null;
          id?: string;
          notes?: string | null;
          routine_id?: string | null;
          started_at?: string;
          title?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          date?: string;
          finished_at?: string | null;
          id?: string;
          notes?: string | null;
          routine_id?: string | null;
          started_at?: string;
          title?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'workout_sessions_routine_id_fkey';
            columns: ['routine_id'];
            isOneToOne: false;
            referencedRelation: 'routines';
            referencedColumns: ['id'];
          },
        ];
      };
      workout_sets: {
        Row: {
          completed: boolean;
          created_at: string;
          duration_seconds: number | null;
          exercise_id: string;
          id: string;
          reps: number | null;
          session_id: string;
          set_index: number;
          updated_at: string;
          weight_kg: number | null;
        };
        ComputedFields: never;
        Insert: {
          completed?: boolean;
          created_at?: string;
          duration_seconds?: number | null;
          exercise_id: string;
          id?: string;
          reps?: number | null;
          session_id: string;
          set_index: number;
          updated_at?: string;
          weight_kg?: number | null;
        };
        Update: {
          completed?: boolean;
          created_at?: string;
          duration_seconds?: number | null;
          exercise_id?: string;
          id?: string;
          reps?: number | null;
          session_id?: string;
          set_index?: number;
          updated_at?: string;
          weight_kg?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'workout_sets_exercise_id_fkey';
            columns: ['exercise_id'];
            isOneToOne: false;
            referencedRelation: 'exercises';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'workout_sets_session_id_fkey';
            columns: ['session_id'];
            isOneToOne: false;
            referencedRelation: 'workout_sessions';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      day_log: {
        Row: {
          cycle_flow: string | null;
          date: string | null;
          plan_finalised: boolean;
          plan_kcal: number | null;
          total_sets: number;
          user_id: string | null;
          workout_count: number;
          workout_minutes: number;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      accept_invite: { Args: { code: string }; Returns: string };
      accept_invite_from: { Args: { link_id: string }; Returns: string };
      active_partner_of: { Args: { uid: string }; Returns: string };
      can_read_cycle: { Args: { owner: string }; Returns: boolean };
      can_read_recipes: { Args: { owner: string }; Returns: boolean };
      create_invite: { Args: Record<PropertyKey, never>; Returns: string };
      decline_invite: { Args: { link_id: string }; Returns: undefined };
      get_partner: {
        Args: Record<PropertyKey, never>;
        Returns: {
          cycle_tracking: boolean;
          display_name: string;
          id: string;
          share_cycle: boolean;
          share_recipes: boolean;
          username: string;
        }[];
      };
      grant_comp_access: {
        Args: { p_days?: number; p_note?: string; p_username: string };
        Returns: string;
      };
      has_pro: { Args: Record<PropertyKey, never>; Returns: boolean };
      invite_by_username: { Args: { name: string }; Returns: string };
      pending_invites: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          direction: string;
          expires_at: string;
          invite_code: string;
          link_id: string;
          other_username: string;
        }[];
      };
      redeem_access_code: { Args: { p_code: string }; Returns: string };
      revoke_comp_access: { Args: { p_username: string }; Returns: number };
      search_foods: {
        Args: { lim?: number; providers: string[]; q: string };
        Returns: {
          country: string;
          name: string;
          nutrients: Json;
          portions: Json;
          provider: string;
          provider_food_id: string;
          score: number;
          updated_at: string;
        }[];
      };
      set_username: { Args: { name: string }; Returns: string };
      unlink: { Args: Record<PropertyKey, never>; Returns: undefined };
      username_available: { Args: { name: string }; Returns: boolean };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
