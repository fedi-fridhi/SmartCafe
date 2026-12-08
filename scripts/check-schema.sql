USE smartcafe_db;
-- Vérifier la présence des champs ajoutés et la non suppression des données.
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND ((TABLE_NAME='products' AND COLUMN_NAME IN ('archived','stock_quantity'))
    OR (TABLE_NAME='cafe_tables' AND COLUMN_NAME IN ('archived','cleanliness'))
    OR (TABLE_NAME='orders' AND COLUMN_NAME IN ('payment_status','guest_tracking_hash')))
ORDER BY TABLE_NAME, COLUMN_NAME;
SELECT TABLE_NAME FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('notifications','payment_records','loyalty_accounts','loyalty_transactions');
