-- 091 down — remove order messages.
DROP TABLE IF EXISTS tradeops.order_message_reads;
DROP TABLE IF EXISTS tradeops.order_messages;
DROP FUNCTION IF EXISTS tradeops.forbid_message_change();
DROP FUNCTION IF EXISTS tradeops.can_use_channel(uuid, text, text);
