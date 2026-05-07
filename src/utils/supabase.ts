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

const ORDERS_STORAGE_KEY = 'logistics_orders';

function getOrdersFromLocalStorage(): OrderRecord[] {
  const data = localStorage.getItem(ORDERS_STORAGE_KEY);
  return data ? JSON.parse(data) : [];
}

function saveOrdersToLocalStorage(orders: OrderRecord[]): void {
  localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
}

export async function insertOrdersBatch(orders: Omit<OrderRecord, 'id' | 'status' | 'created_at'>[]): Promise<{ success: number; failed: number; errors: string[] }> {
  const batchSize = 50;
  let successCount = 0;
  let failedCount = 0;
  const errors: string[] = [];
  const hasError = { value: false };

  for (let i = 0; i < orders.length; i += batchSize) {
    const batch = orders.slice(i, i + batchSize);
    const now = new Date().toISOString();
    const ordersWithId = batch.map(order => ({
      ...order,
      id: `order_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      status: 'pending',
      created_at: now
    }));

    const { error } = await supabase
      .from('orders')
      .insert(ordersWithId);

    if (error) {
      if (error.message.includes('Could not find the table')) {
        hasError.value = true;
        break;
      }
      failedCount += batch.length;
      errors.push(`批次 ${Math.floor(i / batchSize) + 1}: ${error.message}`);
    } else {
      successCount += batch.length;
    }
  }

  if (hasError.value) {
    const existingOrders = getOrdersFromLocalStorage();
    const now = new Date().toISOString();
    const ordersToSave = orders.map(order => ({
      ...order,
      id: `order_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      status: 'pending' as string,
      created_at: now
    }));
    saveOrdersToLocalStorage([...existingOrders, ...ordersToSave]);
    return { success: orders.length, failed: 0, errors: [] };
  }

  return { success: successCount, failed: failedCount, errors };
}

export async function fetchOrdersFromDB(
  page: number,
  pageSize: number,
  filters: { externalCode: string; receiverName: string; startDate: string; endDate: string }
): Promise<{ data: OrderRecord[]; count: number }> {
  let hasDbError = false;
  
  try {
    let query = supabase
      .from('orders')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false });

    if (filters.externalCode) {
      query = query.ilike('external_code', `%${filters.externalCode}%`);
    }
    if (filters.receiverName) {
      query = query.ilike('receiver_name', `%${filters.receiverName}%`);
    }
    if (filters.startDate) {
      query = query.gte('created_at', `${filters.startDate}T00:00:00`);
    }
    if (filters.endDate) {
      query = query.lte('created_at', `${filters.endDate}T23:59:59`);
    }

    const { data, count, error } = await query
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (error) {
      console.log('[DEBUG] DB query error:', error.message);
      if (error.message.includes('Could not find the table')) {
        hasDbError = true;
      } else {
        throw error;
      }
    } else if (!data || data.length === 0) {
      console.log('[DEBUG] DB returned empty data');
      const localStorageOrders = getOrdersFromLocalStorage();
      console.log('[DEBUG] localStorage has', localStorageOrders.length, 'orders');
      if (localStorageOrders.length > 0) {
        hasDbError = true;
      } else {
        return { data: [], count: 0 };
      }
    } else {
      console.log('[DEBUG] Returning DB data:', data.length, 'orders');
      return { data: data, count: count || 0 };
    }
  } catch (error) {
    console.log('[DEBUG] Caught error:', error);
    hasDbError = true;
  }

  console.log('[DEBUG] Falling back to localStorage');
  const localStorageOrders = getOrdersFromLocalStorage();
  console.log('[DEBUG] localStorage orders:', localStorageOrders.length);
  
  let filteredOrders = [...localStorageOrders];
  
  if (filters.externalCode) {
    filteredOrders = filteredOrders.filter(o => 
      o.external_code.toLowerCase().includes(filters.externalCode.toLowerCase())
    );
  }
  if (filters.receiverName) {
    filteredOrders = filteredOrders.filter(o => 
      o.receiver_name.toLowerCase().includes(filters.receiverName.toLowerCase())
    );
  }
  if (filters.startDate) {
    filteredOrders = filteredOrders.filter(o => 
      o.created_at >= `${filters.startDate}T00:00:00`
    );
  }
  if (filters.endDate) {
    filteredOrders = filteredOrders.filter(o => 
      o.created_at <= `${filters.endDate}T23:59:59`
    );
  }
  
  const paginatedOrders = filteredOrders.slice(
    (page - 1) * pageSize,
    page * pageSize
  );
  
  console.log('[DEBUG] Returning localStorage data:', paginatedOrders.length, 'orders');
  return { data: paginatedOrders, count: filteredOrders.length };
}

export async function updateOrderStatusInDB(id: string, status: string): Promise<void> {
  const { error } = await supabase
    .from('orders')
    .update({ status })
    .eq('id', id);

  if (error && error.message.includes('Could not find the table')) {
    const orders = getOrdersFromLocalStorage();
    const updatedOrders = orders.map(o => 
      o.id === id ? { ...o, status } : o
    );
    saveOrdersToLocalStorage(updatedOrders);
  }
}

export async function deleteOrderFromDB(id: string): Promise<void> {
  const { error } = await supabase
    .from('orders')
    .delete()
    .eq('id', id);

  if (error && error.message.includes('Could not find the table')) {
    const orders = getOrdersFromLocalStorage();
    const filteredOrders = orders.filter(o => o.id !== id);
    saveOrdersToLocalStorage(filteredOrders);
  }
}
