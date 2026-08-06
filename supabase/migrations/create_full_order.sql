CREATE OR REPLACE FUNCTION create_full_order(
  p_store_id UUID,
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_delivery_type TEXT,
  p_delivery_date DATE,
  p_delivery_time TIME,
  p_total_amount NUMERIC,
  p_deposit_amount NUMERIC,
  p_product_name TEXT,
  p_quantity INT,
  p_customization_details TEXT
) RETURNS UUID AS $$
DECLARE
  v_customer_id UUID;
  v_order_id UUID;
  v_balance_due NUMERIC;
BEGIN
  -- 1. Cria ou recupera o cliente
  SELECT id INTO v_customer_id 
  FROM customers 
  WHERE phone = p_customer_phone AND store_id = p_store_id;

  IF v_customer_id IS NULL THEN
    INSERT INTO customers (store_id, name, phone)
    VALUES (p_store_id, p_customer_name, p_customer_phone)
    RETURNING id INTO v_customer_id;
  END IF;

  -- 2. Calcula o saldo pendente
  v_balance_due := p_total_amount - COALESCE(p_deposit_amount, 0);

  -- 3. Insere o pedido com o store_id correto
  INSERT INTO orders (
    store_id,
    customer_id,
    delivery_type,
    delivery_date,
    delivery_time,
    total_amount,
    deposit_amount,
    balance_due,
    status
  ) VALUES (
    p_store_id,
    v_customer_id,
    p_delivery_type,
    p_delivery_date,
    p_delivery_time,
    p_total_amount,
    COALESCE(p_deposit_amount, 0),
    v_balance_due,
    CASE WHEN COALESCE(p_deposit_amount, 0) > 0 THEN 'CONFIRMED' ELSE 'PENDING_PAYMENT' END
  ) RETURNING id INTO v_order_id;

  -- 4. Insere o item do pedido
  INSERT INTO order_items (
    order_id,
    product_name,
    quantity,
    customization_details
  ) VALUES (
    v_order_id,
    p_product_name,
    p_quantity,
    p_customization_details
  );

  RETURN v_order_id;
END;
$$ LANGUAGE plpgsql;