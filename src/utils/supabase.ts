import { createClient } from '@supabase/supabase-js';
import type { Order } from '@/types';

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

function saveOrdersToLocalStorage(orders: Order[]): { success: number; failed: number; errors: string[] } {
  const existingOrders = getOrdersFromLocalStorage();
  const newOrders: Order[] = orders.map(order => ({
    ...order,
    id: `local-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    status: 'pending' as Order['status'],
    createdAt: new Date().toISOString()
  }));
  
  const allOrders = [...existingOrders, ...newOrders];
  localStorage.setItem('orders', JSON.stringify(allOrders));
  
  return {
    success: newOrders.length,
    failed: 0,
    errors: []
  };
}

function getOrdersFromLocalStorage(): Order[] {
  try {
    const data = localStorage.getItem('orders');
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function insertOrdersBatch(orders: Omit<OrderRecord, 'id' | 'status' | 'created_at'>[]): Promise<{ success: number; failed: number; errors: string[] }> {
  const batchSize = 50;
  let successCount = 0;
  let failedCount = 0;
  const errors: string[] = [];
  const hasValidConfig = supabaseUrl && supabaseKey;

  if (!hasValidConfig) {
    const orderObjects: Order[] = orders.map(o => ({
      id: '',
      externalCode: o.external_code,
      senderName: o.sender_name,
      senderPhone: o.sender_phone,
      senderAddress: o.sender_address,
      receiverName: o.receiver_name,
      receiverPhone: o.receiver_phone,
      receiverAddress: o.receiver_address,
      weight: o.weight,
      quantity: o.quantity,
      temperature: o.temperature,
      remark: o.remark,
      status: 'pending',
      createdAt: new Date().toISOString()
    }));
    return saveOrdersToLocalStorage(orderObjects);
  }

  try {
    for (let i = 0; i < orders.length; i += batchSize) {
      const batch = orders.slice(i, i + batchSize);
      const { error } = await supabase
        .from('orders')
        .insert(batch);

      if (error) {
        if (error.message.includes('Could not find the table') || error.message.includes('relation "orders" does not exist')) {
          const orderObjects: Order[] = orders.map(o => ({
            id: '',
            externalCode: o.external_code,
            senderName: o.sender_name,
            senderPhone: o.sender_phone,
            senderAddress: o.sender_address,
            receiverName: o.receiver_name,
            receiverPhone: o.receiver_phone,
            receiverAddress: o.receiver_address,
            weight: o.weight,
            quantity: o.quantity,
            temperature: o.temperature,
            remark: o.remark,
            status: 'pending',
            createdAt: new Date().toISOString()
          }));
          return saveOrdersToLocalStorage(orderObjects);
        }
        failedCount += batch.length;
        errors.push(`批次 ${Math.floor(i / batchSize) + 1}: ${error.message}`);
      } else {
        successCount += batch.length;
      }
    }
  } catch (error) {
    const orderObjects: Order[] = orders.map(o => ({
      id: '',
      externalCode: o.external_code,
      senderName: o.sender_name,
      senderPhone: o.sender_phone,
      senderAddress: o.sender_address,
      receiverName: o.receiver_name,
      receiverPhone: o.receiver_phone,
      receiverAddress: o.receiver_address,
      weight: o.weight,
      quantity: o.quantity,
      temperature: o.temperature,
      remark: o.remark,
      status: 'pending',
      createdAt: new Date().toISOString()
    }));
    return saveOrdersToLocalStorage(orderObjects);
  }

  return { success: successCount, failed: failedCount, errors };
}

export async function fetchOrdersFromDB(page: number, pageSize: number, filters: {
  externalCode?: string;
  receiverName?: string;
  startDate?: string;
  endDate?: string;
}): Promise<{ data: OrderRecord[]; count: number }> {
  const hasValidConfig = supabaseUrl && supabaseKey;

  if (!hasValidConfig) {
    const orders = getOrdersFromLocalStorage();
    let filteredOrders = orders.map(o => ({
      id: o.id,
      external_code: o.externalCode,
      sender_name: o.senderName,
      sender_phone: o.senderPhone,
      sender_address: o.senderAddress,
      receiver_name: o.receiverName,
      receiver_phone: o.receiverPhone,
      receiver_address: o.receiverAddress,
      weight: o.weight,
      quantity: o.quantity,
      temperature: o.temperature,
      remark: o.remark,
      status: o.status,
      created_at: o.createdAt
    }));

    if (filters.externalCode) {
      filteredOrders = filteredOrders.filter(o => 
        o.external_code?.toLowerCase().includes(filters.externalCode?.toLowerCase() || '')
      );
    }
    if (filters.receiverName) {
      filteredOrders = filteredOrders.filter(o => 
        o.receiver_name?.toLowerCase().includes(filters.receiverName?.toLowerCase() || '')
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

    filteredOrders.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    const startIndex = (page - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    const paginatedOrders = filteredOrders.slice(startIndex, endIndex);

    return { data: paginatedOrders, count: filteredOrders.length };
  }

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
      if (error.message.includes('Could not find the table') || error.message.includes('relation "orders" does not exist')) {
        const orders = getOrdersFromLocalStorage();
        const filteredOrders = orders.map(o => ({
          id: o.id,
          external_code: o.externalCode,
          sender_name: o.senderName,
          sender_phone: o.senderPhone,
          sender_address: o.senderAddress,
          receiver_name: o.receiverName,
          receiver_phone: o.receiverPhone,
          receiver_address: o.receiverAddress,
          weight: o.weight,
          quantity: o.quantity,
          temperature: o.temperature,
          remark: o.remark,
          status: o.status,
          created_at: o.createdAt
        }));
        return { data: filteredOrders.slice(0, pageSize), count: filteredOrders.length };
      }
      throw error;
    }

    return { data: data || [], count: count || 0 };
  } catch {
    const orders = getOrdersFromLocalStorage();
    const filteredOrders = orders.map(o => ({
      id: o.id,
      external_code: o.externalCode,
      sender_name: o.senderName,
      sender_phone: o.senderPhone,
      sender_address: o.senderAddress,
      receiver_name: o.receiverName,
      receiver_phone: o.receiverPhone,
      receiver_address: o.receiverAddress,
      weight: o.weight,
      quantity: o.quantity,
      temperature: o.temperature,
      remark: o.remark,
      status: o.status,
      created_at: o.createdAt
    }));
    return { data: filteredOrders.slice(0, pageSize), count: filteredOrders.length };
  }
}

export async function updateOrderStatusInDB(id: string, status: Order['status']): Promise<boolean> {
  const hasValidConfig = supabaseUrl && supabaseKey;

  if (!hasValidConfig) {
    const orders = getOrdersFromLocalStorage();
    const updatedOrders = orders.map(o => 
      o.id === id ? { ...o, status } : o
    );
    localStorage.setItem('orders', JSON.stringify(updatedOrders));
    return true;
  }

  try {
    const { error } = await supabase
      .from('orders')
      .update({ status })
      .eq('id', id);

    if (error) {
      if (error.message.includes('Could not find the table') || error.message.includes('relation "orders" does not exist')) {
        const orders = getOrdersFromLocalStorage();
        const updatedOrders = orders.map(o => 
          o.id === id ? { ...o, status } : o
        );
        localStorage.setItem('orders', JSON.stringify(updatedOrders));
        return true;
      }
      return false;
    }
    return true;
  } catch {
    const orders = getOrdersFromLocalStorage();
    const updatedOrders = orders.map(o => 
      o.id === id ? { ...o, status } : o
    );
    localStorage.setItem('orders', JSON.stringify(updatedOrders));
    return true;
  }
}

export async function deleteOrderFromDB(id: string): Promise<boolean> {
  const hasValidConfig = supabaseUrl && supabaseKey;

  if (!hasValidConfig) {
    const orders = getOrdersFromLocalStorage();
    const filteredOrders = orders.filter(o => o.id !== id);
    localStorage.setItem('orders', JSON.stringify(filteredOrders));
    return true;
  }

  try {
    const { error } = await supabase
      .from('orders')
      .delete()
      .eq('id', id);

    if (error) {
      if (error.message.includes('Could not find the table') || error.message.includes('relation "orders" does not exist')) {
        const orders = getOrdersFromLocalStorage();
        const filteredOrders = orders.filter(o => o.id !== id);
        localStorage.setItem('orders', JSON.stringify(filteredOrders));
        return true;
      }
      return false;
    }
    return true;
  } catch {
    const orders = getOrdersFromLocalStorage();
    const filteredOrders = orders.filter(o => o.id !== id);
    localStorage.setItem('orders', JSON.stringify(filteredOrders));
    return true;
  }
}
