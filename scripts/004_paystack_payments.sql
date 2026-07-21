-- Run once in the Supabase SQL editor before enabling Paystack checkout.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded'));
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_provider text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paystack_reference text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'GHS';
CREATE UNIQUE INDEX IF NOT EXISTS orders_paystack_reference_unique ON orders(paystack_reference) WHERE paystack_reference IS NOT NULL;

-- Only the service-role API may execute payment settlement. The row lock and
-- payment_status guard make webhook/callback retries safe and idempotent.
CREATE OR REPLACE FUNCTION complete_paystack_order(p_reference text, p_amount_pesewas bigint, p_currency text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order orders%ROWTYPE;
  v_item jsonb;
  v_product products%ROWTYPE;
  v_qty integer;
  v_size text;
  v_stock integer;
BEGIN
  SELECT * INTO v_order FROM orders WHERE paystack_reference = p_reference FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF v_order.payment_status = 'paid' THEN RETURN to_jsonb(v_order); END IF;
  IF v_order.payment_status <> 'pending' OR v_order.payment_provider <> 'paystack' THEN RAISE EXCEPTION 'Order cannot be paid'; END IF;
  IF round(v_order.total * 100)::bigint <> p_amount_pesewas OR v_order.currency <> p_currency THEN RAISE EXCEPTION 'Payment amount or currency mismatch'; END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_order.items)
  LOOP
    v_qty := (v_item->>'qty')::integer;
    v_size := v_item->>'size';
    IF v_qty < 1 OR v_size IS NULL THEN RAISE EXCEPTION 'Invalid order item'; END IF;
    SELECT * INTO v_product FROM products WHERE id = (v_item->>'product_id')::uuid FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Product not found'; END IF;
    v_stock := COALESCE((v_product.size_inventory->>v_size)::integer, 0);
    IF v_stock < v_qty THEN RAISE EXCEPTION 'Insufficient stock for %', v_product.name; END IF;
    UPDATE products SET
      size_inventory = jsonb_set(COALESCE(size_inventory, '{}'::jsonb), ARRAY[v_size], to_jsonb(v_stock - v_qty)),
      sizes = CASE WHEN v_stock - v_qty = 0 THEN array_remove(sizes, v_size) ELSE sizes END,
      in_stock = CASE WHEN v_stock - v_qty = 0 AND cardinality(array_remove(sizes, v_size)) = 0 THEN false ELSE in_stock END
    WHERE id = v_product.id;
  END LOOP;

  UPDATE orders SET payment_status = 'paid', status = 'processing', paid_at = now(), updated_at = now()
  WHERE id = v_order.id RETURNING * INTO v_order;
  DELETE FROM cart WHERE user_id = v_order.user_id;
  RETURN to_jsonb(v_order);
END;
$$;

REVOKE ALL ON FUNCTION complete_paystack_order(text, bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION complete_paystack_order(text, bigint, text) TO service_role;

DROP POLICY IF EXISTS "orders_select_by_email" ON orders;
CREATE POLICY "orders_select_own" ON orders FOR SELECT USING (auth.uid() = user_id);
