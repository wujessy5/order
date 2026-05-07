import { useState, useEffect } from 'react';
import type { Order } from '@/types';
import { getOrders, updateOrderStatus, deleteOrder } from '@/utils/storage';

const statusConfig: Record<Order['status'], { label: string; color: string; bgColor: string }> = {
  pending: { label: '待提交', color: 'text-orange-600', bgColor: 'bg-orange-100' },
  submitted: { label: '已提交', color: 'text-blue-600', bgColor: 'bg-blue-100' },
  processing: { label: '处理中', color: 'text-cyan-600', bgColor: 'bg-cyan-100' },
  completed: { label: '已完成', color: 'text-green-600', bgColor: 'bg-green-100' }
};

export default function OrderList() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setOrders(getOrders());
  }, []);

  const handleStatusChange = (id: string, status: Order['status']) => {
    updateOrderStatus(id, status);
    setOrders(getOrders());
  };

  const handleDelete = (id: string) => {
    deleteOrder(id);
    setOrders(getOrders());
    setConfirmDeleteId(null);
  };

  const handleCancelDelete = () => {
    setConfirmDeleteId(null);
  };

  return (
    <div className="w-full bg-white rounded-xl shadow-lg p-6">
      <h3 className="text-lg font-semibold text-gray-800 mb-4">订单管理 (共 {orders.length} 条)</h3>
      
      {orders.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          <p>暂无订单数据</p>
          <p className="text-sm mt-2">请先上传Excel文件导入订单</p>
        </div>
      ) : (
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
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b">状态</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b">操作</th>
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
                    <td className="px-4 py-2 border-b">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${status.bgColor} ${status.color}`}>
                        {status.label}
                      </span>
                    </td>
                    <td className="px-4 py-2 border-b">
                      <div className="flex gap-2">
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
      )}
    </div>
  );
}
