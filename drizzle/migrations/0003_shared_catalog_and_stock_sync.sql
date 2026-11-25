CREATE TABLE public.store_products (
  sku TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  subcategory TEXT,
  selling_price NUMERIC NOT NULL DEFAULT 0,
  stock_quantity NUMERIC NOT NULL DEFAULT 0,
  min_stock_alert NUMERIC NOT NULL DEFAULT 0,
  is_archived SMALLINT NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.store_products TO authenticated;
GRANT ALL ON public.store_products TO service_role;
ALTER TABLE public.store_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in staff can view store products" ON public.store_products FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed-in staff can add store products" ON public.store_products FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Signed-in staff can update store products" ON public.store_products FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.store_product_costs (
  sku TEXT PRIMARY KEY REFERENCES public.store_products(sku) ON DELETE CASCADE,
  cost_price NUMERIC NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.store_product_costs TO authenticated;
GRANT ALL ON public.store_product_costs TO service_role;
ALTER TABLE public.store_product_costs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers can view product costs" ON public.store_product_costs FOR SELECT TO authenticated USING (public.is_manager(auth.uid()));
CREATE POLICY "Managers can add product costs" ON public.store_product_costs FOR INSERT TO authenticated WITH CHECK (public.is_manager(auth.uid()));
CREATE POLICY "Managers can update product costs" ON public.store_product_costs FOR UPDATE TO authenticated USING (public.is_manager(auth.uid())) WITH CHECK (public.is_manager(auth.uid()));

CREATE TABLE public.store_stock_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  local_id TEXT NOT NULL,
  sku TEXT NOT NULL REFERENCES public.store_products(sku),
  delta NUMERIC NOT NULL,
  reason TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, local_id)
);
GRANT SELECT ON public.store_stock_events TO authenticated;
GRANT ALL ON public.store_stock_events TO service_role;
ALTER TABLE public.store_stock_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff can view their own stock events" ON public.store_stock_events FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.apply_store_stock_event(
  _local_id TEXT,
  _sku TEXT,
  _delta NUMERIC,
  _reason TEXT,
  _changed_at TIMESTAMPTZ
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _actor_id UUID := auth.uid();
  _event_id UUID;
BEGIN
  IF _actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF _local_id IS NULL OR btrim(_local_id) = '' OR _sku IS NULL OR btrim(_sku) = '' THEN
    RAISE EXCEPTION 'A stock event identifier and SKU are required';
  END IF;
  IF _delta IS NULL OR _delta = 0 THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.store_stock_events (user_id, local_id, sku, delta, reason, changed_at)
  VALUES (_actor_id, _local_id, _sku, _delta, _reason, COALESCE(_changed_at, now()))
  ON CONFLICT (user_id, local_id) DO NOTHING
  RETURNING id INTO _event_id;

  IF _event_id IS NULL THEN
    RETURN FALSE;
  END IF;

  UPDATE public.store_products
  SET stock_quantity = GREATEST(0, stock_quantity + _delta),
      updated_at = GREATEST(updated_at, COALESCE(_changed_at, now()))
  WHERE sku = _sku;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product % is not available in the shared catalogue', _sku;
  END IF;
  RETURN TRUE;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_store_stock_event(TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_store_stock_event(TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ) TO authenticated;