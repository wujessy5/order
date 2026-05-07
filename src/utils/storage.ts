import type { Order } from '@/types';

const STORAGE_KEY = 'logistics_orders';

export function getOrders(): Order[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveOrders(orders: Order[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
}

export function addOrder(order: Omit<Order, 'id' | 'status' | 'createdAt'>): Order {
  const orders = getOrders();
  const newOrder: Order = {
    ...order,
    id: `ORD-${Date.now()}`,
    status: 'pending',
    createdAt: new Date().toISOString()
  };
  orders.push(newOrder);
  saveOrders(orders);
  return newOrder;
}

export function addOrders(orders: Array<Omit<Order, 'id' | 'status' | 'createdAt'>>): Order[] {
  const existingOrders = getOrders();
  const newOrders: Order[] = orders.map(order => ({
    ...order,
    id: `ORD-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    status: 'pending',
    createdAt: new Date().toISOString()
  }));
  existingOrders.push(...newOrders);
  saveOrders(existingOrders);
  return newOrders;
}

export function updateOrderStatus(id: string, status: Order['status']): void {
  const orders = getOrders();
  const index = orders.findIndex(o => o.id === id);
  if (index !== -1) {
    orders[index].status = status;
    saveOrders(orders);
  }
}

export function deleteOrder(id: string): void {
  const orders = getOrders();
  const filtered = orders.filter(o => o.id !== id);
  saveOrders(filtered);
}

export function getOrderById(id: string): Order | undefined {
  const orders = getOrders();
  return orders.find(o => o.id === id);
}
