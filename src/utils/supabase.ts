import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseKey);

export interface OrderRecord {
  id: string;
  external_code: string;
  sender_name: string;
  sender_phone: string;
  sender_address: string;
  receiver_name: string;
  receiver_phone: string;
  receiver_address: string;
  weight: number;
  quantity: number;
  temperature: string;
  remark: string;
  status: string;
  created_at: string;
}

export async function insertOrdersBatch(orders: Omit<OrderRecord, 'id' | 'status' | 'created_at'>[]): Promise<{ success: number; failed: number; errors: string[] }> {
  const batchSize = 50;
  let successCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  for (let i = 0; i < orders.length; i += batchSize) {
    const batch = orders.slice(i, i + batchSize);
    const { error } = await supabase
      .from('orders')
      .insert(batch);

    if (error) {
      failedCount += batch.length;
      errors.push(`批次 ${Math.floor(i / batchSize) + 1}: ${error.message}`);
    } else {
      successCount += batch.length;
    }
  }

  return { success: successCount, failed: failedCount, errors };
}
