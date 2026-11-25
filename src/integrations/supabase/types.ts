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
      error_reports: {
        Row: {
          ai_summary: string | null
          created_at: string
          extra_context: Json
          id: string
          local_id: string
          message: string
          online: boolean
          reported_at: string
          route: string
          screen: string | null
          stack: string | null
          staff_notes: string | null
          status: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          ai_summary?: string | null
          created_at?: string
          extra_context?: Json
          id?: string
          local_id: string
          message?: string
          online?: boolean
          reported_at?: string
          route?: string
          screen?: string | null
          stack?: string | null
          staff_notes?: string | null
          status?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          ai_summary?: string | null
          created_at?: string
          extra_context?: Json
          id?: string
          local_id?: string
          message?: string
          online?: boolean
          reported_at?: string
          route?: string
          screen?: string | null
          stack?: string | null
          staff_notes?: string | null
          status?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          line_no: number
          order_local_id: string
          product_name: string
          quantity: number
          sku: string | null
          unit_cost: number
          unit_price: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          line_no?: number
          order_local_id: string
          product_name: string
          quantity?: number
          sku?: string | null
          unit_cost?: number
          unit_price?: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          line_no?: number
          order_local_id?: string
          product_name?: string
          quantity?: number
          sku?: string | null
          unit_cost?: number
          unit_price?: number
          user_id?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          cashier_id: string | null
          created_at: string
          id: string
          local_id: string
          payment_method: string
          sold_at: string
          split_details: Json
          status: string
          total_amount: number
          user_id: string
        }
        Insert: {
          cashier_id?: string | null
          created_at?: string
          id?: string
          local_id: string
          payment_method?: string
          sold_at?: string
          split_details?: Json
          status?: string
          total_amount?: number
          user_id: string
        }
        Update: {
          cashier_id?: string | null
          created_at?: string
          id?: string
          local_id?: string
          payment_method?: string
          sold_at?: string
          split_details?: Json
          status?: string
          total_amount?: number
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          role: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          role?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          role?: string | null
        }
        Relationships: []
      }
      shifts: {
        Row: {
          cashier_id: string | null
          closed_at: string | null
          closing_cash_counted: number | null
          created_at: string
          difference: number | null
          expected_cash: number | null
          id: string
          local_id: string
          opened_at: string | null
          opening_float: number
          status: string
          user_id: string
        }
        Insert: {
          cashier_id?: string | null
          closed_at?: string | null
          closing_cash_counted?: number | null
          created_at?: string
          difference?: number | null
          expected_cash?: number | null
          id?: string
          local_id: string
          opened_at?: string | null
          opening_float?: number
          status?: string
          user_id: string
        }
        Update: {
          cashier_id?: string | null
          closed_at?: string | null
          closing_cash_counted?: number | null
          created_at?: string
          difference?: number | null
          expected_cash?: number | null
          id?: string
          local_id?: string
          opened_at?: string | null
          opening_float?: number
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      stock_adjustments: {
        Row: {
          adjusted_at: string | null
          created_at: string
          delta: number
          id: string
          local_id: string
          product_name: string | null
          reason: string | null
          sku: string | null
          user_id: string
        }
        Insert: {
          adjusted_at?: string | null
          created_at?: string
          delta?: number
          id?: string
          local_id: string
          product_name?: string | null
          reason?: string | null
          sku?: string | null
          user_id: string
        }
        Update: {
          adjusted_at?: string | null
          created_at?: string
          delta?: number
          id?: string
          local_id?: string
          product_name?: string | null
          reason?: string | null
          sku?: string | null
          user_id?: string
        }
        Relationships: []
      }
      store_product_costs: {
        Row: {
          cost_price: number
          sku: string
          updated_at: string
        }
        Insert: {
          cost_price?: number
          sku: string
          updated_at?: string
        }
        Update: {
          cost_price?: number
          sku?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_product_costs_sku_fkey"
            columns: ["sku"]
            isOneToOne: true
            referencedRelation: "store_products"
            referencedColumns: ["sku"]
          },
        ]
      }
      store_products: {
        Row: {
          category: string
          is_archived: number
          min_stock_alert: number
          name: string
          selling_price: number
          sku: string
          stock_quantity: number
          subcategory: string | null
          updated_at: string
        }
        Insert: {
          category: string
          is_archived?: number
          min_stock_alert?: number
          name: string
          selling_price?: number
          sku: string
          stock_quantity?: number
          subcategory?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          is_archived?: number
          min_stock_alert?: number
          name?: string
          selling_price?: number
          sku?: string
          stock_quantity?: number
          subcategory?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      store_stock_events: {
        Row: {
          changed_at: string
          created_at: string
          delta: number
          id: string
          local_id: string
          reason: string | null
          sku: string
          user_id: string
        }
        Insert: {
          changed_at?: string
          created_at?: string
          delta: number
          id?: string
          local_id: string
          reason?: string | null
          sku: string
          user_id: string
        }
        Update: {
          changed_at?: string
          created_at?: string
          delta?: number
          id?: string
          local_id?: string
          reason?: string | null
          sku?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_stock_events_sku_fkey"
            columns: ["sku"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["sku"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_store_stock_event: {
        Args: {
          _changed_at: string
          _delta: number
          _local_id: string
          _reason: string
          _sku: string
        }
        Returns: boolean
      }
      is_manager: { Args: { _user_id: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
