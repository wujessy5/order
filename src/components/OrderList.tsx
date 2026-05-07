import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/utils/supabase';
import type { Order } from '@/types';

const statusConfig: Record<Order['status'], { label: string; color: string; bgColor: string }> = {
  pending: { label: '待提交', color: 'text-orange-600', bgColor: 'bg-orange-100' },
  submitted: { label: '已提交', color: 'text-blue-600', bgColor: 'bg-blue-100' },
  processing: { label: '处理中', color: 'text-cyan-600', bgColor: 'bg-cyan-100' },
  completed: { label: '已完成', color: 'text-green-600', bgColor: 'bg-green-100' }
};

interface OrderRecord {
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
  status: Order['status'];
  created_at: string;
}

export default function OrderList() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  
  const [filters, setFilters] = useState({
    externalCode: '',
    receiverName: '',
    startDate: '',
    endDate: ''
  });
  
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 20,
    total: 0
  });

  const fetchOrders = useMemo(() => {
    return async () => {
      setLoading(true);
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
          .range((pagination.current - 1) * pagination.pageSize, pagination.current * pagination.pageSize - 1);

        if (error) {
          console.error('Failed to fetch orders:', error);
          setOrders([]);
          setPagination(prev => ({ ...prev, total: 0 }));
        } else {
          const mappedOrders: Order[] = (data || []).map((record: OrderRecord) => ({
            id: record.id,
            externalCode: record.external_code,
            senderName: record.sender_name,
            senderPhone: record.sender_phone,
            senderAddress: record.sender_address,
            receiverName: record.receiver_name,
            receiverPhone: record.receiver_phone,
            receiverAddress: record.receiver_address,
            weight: record.weight,
            quantity: record.quantity,
            temperature: record.temperature,
            remark: record.remark,
            status: record.status,
            createdAt: record.created_at
          }));
          setOrders(mappedOrders);
          setPagination(prev => ({ ...prev, total: count || 0 }));
        }
      } catch (error) {
        console.error('Fetch orders error:', error);
        setOrders([]);
        setPagination(prev => ({ ...prev, total: 0 }));
      } finally {
        setLoading(false);
      }
    };
  }, [filters, pagination]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleStatusChange = async (id: string, status: Order['status']) => {
    const { error } = await supabase
      .from('orders')
      .update({ status })
      .eq('id', id);
    
    if (!error) {
      await fetchOrders();
    }
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase
      .from('orders')
      .delete()
      .eq('id', id);
    
    if (!error) {
      await fetchOrders();
    }
    setConfirmDeleteId(null);
  };

  const handleCancelDelete = () => {
    setConfirmDeleteId(null);
  };

  const handleFilterChange = (key: keyof typeof filters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPagination(prev => ({ ...prev, current: 1 }));
  };

  const handlePageChange = (page: number) => {
    setPagination(prev => ({ ...prev, current: page }));
  };

  const handlePageSizeChange = (pageSize: number) => {
    setPagination(prev => ({ ...prev, pageSize, current: 1 }));
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const pageCount = Math.ceil(pagination.total / pagination.pageSize);
  const pages = Array.from({ length: Math.min(5, pageCount) }, (_, i) => {
    let page = i + 1;
    if (pagination.current > 3 && pagination.current <= pageCount - 2) {
      page = pagination.current - 2 + i;
    } else if (pagination.current > pageCount - 2) {
      page = pageCount - 4 + i;
    }
    return Math.max(1, Math.min(page, pageCount));
  });

  return (
    <div className="w-full bg-white rounded-xl shadow-lg p-6">
      <h3 className="text-lg font-semibold text-gray-800 mb-4">订单管理</h3>

      <div className="mb-4 p-4 bg-gray-50 rounded-lg">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">外部编码</label>
            <input
              type="text"
              value={filters.externalCode}
              onChange={(e) => handleFilterChange('externalCode', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              placeholder="搜索外部编码"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">收件人姓名</label>
            <input
              type="text"
              value={filters.receiverName}
              onChange={(e) => handleFilterChange('receiverName', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              placeholder="搜索收件人姓名"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">开始日期</label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">结束日期</label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end mt-3">
          <button
            onClick={() => {
              setFilters({ externalCode: '', receiverName: '', startDate: '', endDate: '' });
              setPagination(prev => ({ ...prev, current: 1 }));
            }}
            className="px-4 py-2 text-sm text-gray-600 bg-gray-200 rounded-lg hover:bg-gray-300 transition-colors"
          >
            重置筛选
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12">
          <svg className="w-8 h-8 mx-auto text-blue-500 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="mt-2 text-gray-500">加载中...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          <p>暂无订单数据</p>
          <p className="text-sm mt-2">请先上传Excel文件导入订单</p>
        </div>
      ) : (
        <>
          <div className="mb-2 text-sm text-gray-500">
            共 {pagination.total} 条记录，显示第 {(pagination.current - 1) * pagination.pageSize + 1} - {Math.min(pagination.current * pagination.pageSize, pagination.total)} 条
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b">订单编号</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b">外部编码</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b">发件人</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b">收件人</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b">收件电话</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b">重量(kg)</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b">件数</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b">温层</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b">提交时间</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b">状态</th>
                  <th className="px-4 py-2 text-center text-sm font-medium text-gray-600 border-b">操作</th>
                </tr>
              </thead>
              <tbody>
                {orders.map(order => {
                  const status = statusConfig[order.status];
                  return (
                    <tr key={order.id} className="hover:bg-gray-50">
                      <td className="px-4 py-2 text-sm text-gray-800 border-b">{order.id}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b">{order.externalCode}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b">{order.senderName}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b">{order.receiverName}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b">{order.receiverPhone}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b">{order.weight}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b">{order.quantity}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b">{order.temperature}</td>
                      <td className="px-4 py-2 text-sm text-gray-600 border-b">{formatDate(order.createdAt)}</td>
                      <td className="px-4 py-2 border-b">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${status.bgColor} ${status.color}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-4 py-2 border-b">
                        <div className="flex gap-2 justify-center">
                          {order.status === 'pending' && (
                            <button
                              onClick={() => handleStatusChange(order.id, 'submitted')}
                              className="px-3 py-1 text-sm bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
                            >
                              提交
                            </button>
                          )}
                          {order.status === 'submitted' && (
                            <button
                              onClick={() => handleStatusChange(order.id, 'processing')}
                              className="px-3 py-1 text-sm bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
                            >
                              开始处理
                            </button>
                          )}
                          {order.status === 'processing' && (
                            <button
                              onClick={() => handleStatusChange(order.id, 'completed')}
                              className="px-3 py-1 text-sm bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
                            >
                              完成
                            </button>
                          )}
                          {confirmDeleteId === order.id ? (
                            <div className="flex gap-1">
                              <button
                                onClick={() => handleDelete(order.id)}
                                className="px-3 py-1 text-sm bg-red-500 text-white rounded hover:bg-red-600 transition-colors"
                              >
                                确认
                              </button>
                              <button
                                onClick={handleCancelDelete}
                                className="px-3 py-1 text-sm bg-gray-200 text-gray-700 rounded hover:bg-gray-300 transition-colors"
                              >
                                取消
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setConfirmDeleteId(order.id)}
                              className="px-3 py-1 text-sm bg-red-100 text-red-600 rounded hover:bg-red-200 transition-colors"
                            >
                              删除
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between mt-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">每页显示</span>
              <select
                value={pagination.pageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                className="px-3 py-1 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <span className="text-sm text-gray-600">条</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => handlePageChange(pagination.current - 1)}
                disabled={pagination.current === 1}
                className="px-3 py-1 border border-gray-300 rounded-lg text-sm hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                上一页
              </button>
              
              {pagination.current > 3 && pageCount > 5 && (
                <>
                  <button
                    onClick={() => handlePageChange(1)}
                    className="px-3 py-1 border border-gray-300 rounded-lg text-sm hover:bg-gray-100"
                  >
                    1
                  </button>
                  <span className="px-2 text-gray-400">...</span>
                </>
              )}
              
              {pages.map(page => (
                <button
                  key={page}
                  onClick={() => handlePageChange(page)}
                  className={`px-3 py-1 border rounded-lg text-sm transition-colors ${
                    pagination.current === page
                      ? 'bg-blue-500 text-white border-blue-500'
                      : 'border-gray-300 hover:bg-gray-100'
                  }`}
                >
                  {page}
                </button>
              ))}
              
              {pagination.current < pageCount - 2 && pageCount > 5 && (
                <>
                  <span className="px-2 text-gray-400">...</span>
                  <button
                    onClick={() => handlePageChange(pageCount)}
                    className="px-3 py-1 border border-gray-300 rounded-lg text-sm hover:bg-gray-100"
                  >
                    {pageCount}
                  </button>
                </>
              )}
              
              <button
                onClick={() => handlePageChange(pagination.current + 1)}
                disabled={pagination.current === pageCount}
                className="px-3 py-1 border border-gray-300 rounded-lg text-sm hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                下一页
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
