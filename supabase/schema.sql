-- Zhingat Food Delivery Platform — Supabase PostgreSQL Schema
-- Run this in your Supabase SQL Editor when connecting your live project.

create extension if not exists "pgcrypto";

-- 1. User Role Enum
do $$ begin
  create type user_role as enum ('customer', 'restaurant', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type restaurant_status as enum ('pending', 'approved', 'rejected', 'suspended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type order_status as enum (
    'placed',
    'confirmed',
    'preparing',
    'ready',
    'picked_up',
    'out_for_delivery',
    'delivered',
    'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type payout_status as enum ('pending', 'processing', 'settled');
exception when duplicate_object then null; end $$;

-- 2. Profiles
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  phone text,
  role user_role not null default 'customer',
  created_at timestamptz not null default now()
);

-- 3. Restaurants
create table if not exists restaurants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references profiles(id) on delete set null,
  owner_name text not null,
  owner_email text not null,
  owner_phone text not null,
  name text not null,
  slug text not null unique,
  cuisine text[] not null default '{}',
  address text not null,
  city text not null,
  fssai_license text not null,
  gst_number text,
  cover_image text,
  rating numeric(2,1) not null default 4.2,
  delivery_time_mins integer not null default 30,
  cost_for_two integer not null default 400,
  is_pure_veg boolean not null default false,
  is_open boolean not null default true,
  status restaurant_status not null default 'pending',
  rejection_reason text,
  commission_rate numeric(4,2) not null default 18.00,
  offer_text text,
  distance_km numeric(4,1) not null default 2.4,
  created_at timestamptz not null default now()
);

-- 4. Menu Items
create table if not exists menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  name text not null,
  description text,
  category text not null,
  price integer not null check (price >= 0),
  image_url text,
  is_veg boolean not null default true,
  is_available boolean not null default true,
  is_bestseller boolean not null default false,
  prep_time_mins integer not null default 15,
  created_at timestamptz not null default now()
);

-- 5. Saved Addresses
create table if not exists addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  label text not null check (label in ('Home', 'Work', 'Other')),
  line1 text not null,
  area text not null,
  city text not null,
  pincode text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- 6. Orders
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid references profiles(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  restaurant_name text not null,
  delivery_address text not null,
  subtotal integer not null,
  delivery_fee integer not null default 35,
  tax_amount integer not null default 0,
  discount_amount integer not null default 0,
  coupon_code text,
  total_amount integer not null,
  commission_amount integer not null default 0,
  restaurant_payout integer not null default 0,
  payment_method text not null check (payment_method in ('UPI', 'Card', 'COD')),
  status order_status not null default 'placed',
  rider_name text,
  rider_phone text,
  rider_progress integer not null default 0 check (rider_progress between 0 and 100),
  eta_minutes integer not null default 28,
  notes text,
  placed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Order Items
create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  menu_item_id uuid references menu_items(id) on delete set null,
  name text not null,
  price integer not null,
  quantity integer not null check (quantity > 0),
  is_veg boolean not null default true,
  addon_note text
);

-- 8. Payouts (Date-wise settlement per restaurant)
create table if not exists payouts (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  payout_date date not null,
  order_count integer not null default 0,
  gross_sales integer not null default 0,
  commission_deducted integer not null default 0,
  net_payout integer not null default 0,
  status payout_status not null default 'pending',
  utr_reference text,
  settled_at timestamptz,
  unique (restaurant_id, payout_date)
);

-- 9. Notifications (Restaurant order alerts & Admin approval alerts)
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_role user_role not null,
  restaurant_id uuid references restaurants(id) on delete cascade,
  title text not null,
  message text not null,
  order_id uuid references orders(id) on delete cascade,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 10. Favorites
create table if not exists favorites (
  user_id uuid not null references profiles(id) on delete cascade,
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, restaurant_id)
);

-- Row Level Security (RLS)
alter table profiles enable row level security;
alter table restaurants enable row level security;
alter table menu_items enable row level security;
alter table addresses enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table payouts enable row level security;
alter table notifications enable row level security;
alter table favorites enable row level security;

-- Public & Customers can ONLY view approved restaurants and their menu items
create policy "approved_restaurants_public_read" on restaurants
  for select using (status = 'approved' or owner_id = auth.uid());

create policy "menu_items_read" on menu_items
  for select using (
    exists (
      select 1 from restaurants r
      where r.id = menu_items.restaurant_id
      and (r.status = 'approved' or r.owner_id = auth.uid())
    )
  );

-- Enable Realtime on orders and notifications for live dashboard alerts & tracking map
do $$ begin
  alter publication supabase_realtime add table orders;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table notifications;
exception when duplicate_object then null; end $$;
