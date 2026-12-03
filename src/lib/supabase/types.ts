// Tipos da base de dados (formato do `supabase gen types`), iguais aos do projecto anterior.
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
      ausencias: {
        Row: {
          created_at: string
          dia: string
          id: string
          motivo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dia: string
          id?: string
          motivo: string
          user_id?: string
        }
        Update: {
          created_at?: string
          dia?: string
          id?: string
          motivo?: string
          user_id?: string
        }
        Relationships: []
      }
      conversations: {
        Row: {
          created_at: string
          gerente_unread: number
          id: string
          last_message_at: string
          last_message_preview: string
          member_id: string
          member_unread: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          gerente_unread?: number
          id?: string
          last_message_at?: string
          last_message_preview?: string
          member_id: string
          member_unread?: number
        }
        Update: {
          created_at?: string
          gerente_unread?: number
          id?: string
          last_message_at?: string
          last_message_preview?: string
          member_id?: string
          member_unread?: number
        }
        Relationships: [
          {
            foreignKeyName: "conversations_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          alvo: number
          canal: Database["public"]["Enums"]["canal"] | null
          created_at: string
          created_by: string
          fechada: boolean
          fim: string | null
          id: string
          inicio: string
          metrica: Database["public"]["Enums"]["metrica"]
          periodo: Database["public"]["Enums"]["periodo"]
          prazo_horas: number
          resultado: number | null
          tipo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alvo: number
          canal?: Database["public"]["Enums"]["canal"] | null
          created_at?: string
          created_by?: string
          fechada?: boolean
          fim?: string | null
          id?: string
          inicio?: string
          metrica: Database["public"]["Enums"]["metrica"]
          periodo: Database["public"]["Enums"]["periodo"]
          prazo_horas?: number
          resultado?: number | null
          tipo?: string
          user_id: string
        }
        Update: {
          alvo?: number
          canal?: Database["public"]["Enums"]["canal"] | null
          created_at?: string
          created_by?: string
          fechada?: boolean
          fim?: string | null
          id?: string
          inicio?: string
          metrica?: Database["public"]["Enums"]["metrica"]
          periodo?: Database["public"]["Enums"]["periodo"]
          prazo_horas?: number
          resultado?: number | null
          tipo?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          two_factor_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string
          full_name?: string
          id: string
          two_factor_enabled?: boolean
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          two_factor_enabled?: boolean
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          read_at: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      publications: {
        Row: {
          canal: Database["public"]["Enums"]["canal"]
          clientes: number
          created_at: string
          goal_id: string | null
          gostos: number
          id: string
          mensagens: number
          publicado_at: string
          publicado_em: string
          resultados_ok: boolean
          seguidores: number
          titulo: string
          url: string
          user_id: string
          visualizacoes: number
        }
        ComputedFields: never
        Insert: {
          canal: Database["public"]["Enums"]["canal"]
          clientes?: number
          created_at?: string
          goal_id?: string | null
          gostos?: number
          id?: string
          mensagens?: number
          publicado_at?: string
          publicado_em?: string
          resultados_ok?: boolean
          seguidores?: number
          titulo: string
          url: string
          user_id?: string
          visualizacoes?: number
        }
        Update: {
          canal?: Database["public"]["Enums"]["canal"]
          clientes?: number
          created_at?: string
          goal_id?: string | null
          gostos?: number
          id?: string
          mensagens?: number
          publicado_at?: string
          publicado_em?: string
          resultados_ok?: boolean
          seguidores?: number
          titulo?: string
          url?: string
          user_id?: string
          visualizacoes?: number
        }
        Relationships: [
          {
            foreignKeyName: "publications_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
        ]
      }
      two_factor_codes: {
        Row: {
          attempts: number
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          purpose: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          purpose: string
          session_id: string
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          purpose?: string
          session_id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      verified_sessions: {
        Row: {
          expires_at: string
          session_id: string
          user_id: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          session_id: string
          user_id: string
          verified_at?: string
        }
        Update: {
          expires_at?: string
          session_id?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      gerente_existe: { Args: never; Returns: boolean }
      mark_conversation_read: {
        Args: { _conversation_id: string }
        Returns: undefined
      }
      session_ok: { Args: { _user_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "gerente" | "designer" | "conteudo" | "video" | "lives"
      canal: "instagram" | "facebook" | "tiktok" | "youtube"
      metrica:
        | "publicacoes"
        | "gostos"
        | "visualizacoes"
        | "seguidores"
        | "mensagens"
        | "clientes"
      periodo: "post" | "diaria" | "semanal" | "mensal" | "anual"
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
      app_role: ["gerente", "designer", "conteudo", "video", "lives"],
      canal: ["instagram", "facebook", "tiktok", "youtube"],
      metrica: [
        "publicacoes",
        "gostos",
        "visualizacoes",
        "seguidores",
        "mensagens",
        "clientes",
      ],
      periodo: ["post", "diaria", "semanal", "mensal", "anual"],
    },
  },
} as const
