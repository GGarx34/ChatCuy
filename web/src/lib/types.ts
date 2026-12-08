// Tipe respons API ChatCuy. Bentuk ringkas, hanya yang dipakai UI.

export type Business = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  ai_custom_instructions?: string | null;
  operating_hours?: { open: string; close: string } | null;
  operating_days?: number[] | null;
  status: string;
  timezone: string;
  created_at: string;
  role: MemberRole;
  ai_custom_prompt_allowed?: boolean;
  ai_max_tokens?: number;
  plan_code?: string | null;
  plan_name?: string | null;
};

export type MemberRole = "owner" | "admin" | "staff";

export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "grace"
  | "suspended"
  | "scheduled_for_deletion"
  | "cancelled";

export type Billing = {
  status: SubscriptionStatus;
  trial_ends_at: string | null;
  current_period_starts_at: string | null;
  current_period_ends_at: string | null;
  grace_ends_at: string | null;
  suspended_at: string | null;
  scheduled_deletion_at: string | null;
  plan_code: string;
  plan_name: string;
  billing_interval: "month" | "year";
  price_idr: number;
  product_limit: number;
  staff_limit: number;
  whatsapp_account_limit: number;
  ai_max_tokens?: number;
  ai_custom_prompt_allowed?: boolean;
};

export type Plan = {
  code: string;
  name: string;
  billing_interval: "month" | "year";
  price_idr: number;
  product_limit: number;
  staff_limit: number;
  whatsapp_account_limit: number;
  ai_max_tokens?: number;
  ai_custom_prompt_allowed?: boolean;
};

export type Product = {
  id: string;
  business_id: string;
  sku: string;
  name: string;
  description: string | null;
  price: number | null;
  stock: number;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type OrderStatus =
  | "draft"
  | "pending"
  | "confirmed"
  | "processing"
  | "completed"
  | "cancelled";

export type PaymentStatus =
  | "unpaid"
  | "reported"
  | "verified"
  | "rejected"
  | "not_required";

export type ProductVariant = {
  id: string;
  product_id: string;
  label: string;
  price: number;
  stock: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type OrderItem = {
  id?: string;
  product_id: string;
  product_name: string;
  variant_label?: string | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
};

export type Order = {
  id: string;
  business_id: string;
  customer_id: string;
  conversation_id: string | null;
  order_number: string;
  status: OrderStatus;
  total_amount: number | null;
  notes: string | null;
  payment_method_id: string | null;
  payment_status: PaymentStatus;
  payment_reference: string | null;
  payment_note: string | null;
  payment_verified_at: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
  customer_name: string | null;
  customer_phone: string;
  payment_method_label: string | null;
  payment_method_type?: string | null;
  payment_instructions?: string | null;
  items: OrderItem[];
};

export type PaymentMethod = {
  id: string;
  business_id: string;
  method_type: "bank_transfer" | "qris" | "cod" | "cash" | "other";
  label: string;
  instructions: string;
  is_active: boolean;
  qris_image_path?: string | null;
  created_at: string;
  updated_at: string;
};

export type Notification = {
  id: string;
  type: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

export type StockMovement = {
  id: string;
  product_id: string;
  sku?: string;
  product_name?: string;
  quantity_change: number;
  previous_stock: number;
  new_stock: number;
  reason: string;
  created_by: string;
  created_at: string;
};

export type Invoice = {
  id: string;
  order_id?: string;
  plan_code?: string;
  status: string;
  amount_idr: number;
  payment_url: string | null;
  expires_at: string;
  paid_at?: string | null;
  created_at: string;
  qr_string: string | null;
  token?: string | null;
  redirect_url: string | null;
};

export type ApiError = {
  status: number;
  code: string | null;
  message: string;
};
