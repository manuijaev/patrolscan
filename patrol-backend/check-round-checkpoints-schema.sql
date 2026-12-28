-- Check the actual column names in round_checkpoints table
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'round_checkpoints'
ORDER BY ordinal_position;
