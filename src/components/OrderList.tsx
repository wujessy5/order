import { useState, useEffect, useMemo, useCallback } from 'react';
import { fetchOrdersFromDB, updateOrderStatusInDB, deleteOrderFromDB, insertOrdersBatch } from '@/utils/supabase';
import type { Order } from '@/types';
import type { ParsedExcelData, ParseProgress } from '@/types';
import { parseExcelFile, mapRawDataToOrders } from '@/utils/excelParser';
import Modal from './Modal';

const statusConfig: Record<Order['status'], { label: string; color: string; bgColor: string }> = {
  pending: { label: '待提交', color: 'text-orange-600', bgColor: 'bg-orange-100' },
  submitted: { label: '已提交', color: 'text-blue-600', bgColor: 'bg-blue-100' },
  processing: { label: '处理中', color: 'text-cyan-600', bgColor: 'bg-cyan-100' },
  completed: { label: '已完成', color: 'text-green-600', bgColor: 'bg-green-100' }
};

export default function OrderList() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showImportModal, setShowImportModal] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importProgress, setImportProgress] = useState<ParseProgress | null>(null);
  const [importSuccess, setImportSuccess] = useState(false);
  const [importResult, setImportResult] = useState<{ success: number; failed: number } | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  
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

  const fetchOrders = useCallback(async (searchFilters = filters) => {
    setLoading(true);
    try {
      const queryFilters = {
        ...searchFilters,
        endDate: searchFilters.startDate && !searchFilters.endDate ? searchFilters.startDate : searchFilters.endDate
      };
      
      const { data, count } = await fetchOrdersFromDB(
        pagination.current,
        pagination.pageSize,
        queryFilters
      );

      const mappedOrders: Order[] = data.map((record) => ({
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
        status: record.status as Order['status'],
        createdAt: record.created_at
      }));
      
      setOrders(mappedOrders);
      setPagination(prev => ({ ...prev, total: count || 0 }));
    } catch (error) {
      console.error('Fetch orders error:', error);
      setOrders([]);
      setPagination(prev => ({ ...prev, total: 0 }));
    } finally {
      setLoading(false);
    }
  }, [pagination.current, pagination.pageSize]);

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleStatusChange = async (id: string, status: Order['status']) => {
    await updateOrderStatusInDB(id, status);
    await fetchOrders();
  };

  const handleDelete = async (id: string) => {
    await deleteOrderFromDB(id);
    await fetchOrders();
    setConfirmDeleteId(null);
  };

  const handleCancelDelete = () => {
    setConfirmDeleteId(null);
  };

  const handleSelectAll = () => {
    if (selectedIds.size === orders.length) {
      setSelectedIds(new Set());
    } else {
      const allIds = new Set(orders.map(order => order.id));
      setSelectedIds(allIds);
    }
  };

  const handleSelectRow = (id: string) => {
    const newSelectedIds = new Set(selectedIds);
    if (newSelectedIds.has(id)) {
      newSelectedIds.delete(id);
    } else {
      newSelectedIds.add(id);
    }
    setSelectedIds(newSelectedIds);
  };

  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) return;
    
    const idsArray = Array.from(selectedIds);
    for (let i = 0; i < idsArray.length; i++) {
      await deleteOrderFromDB(idsArray[i]);
    }
    setSelectedIds(new Set());
    await fetchOrders();
  };

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isExcel = file.type === 'application/vnd.ms-excel' ||
      file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.name.endsWith('.xls') ||
      file.name.endsWith('.xlsx');

    if (!isExcel) {
      alert('请上传Excel文件（.xls或.xlsx格式）');
      return;
    }

    setImportLoading(true);
    setImportProgress(null);
    setImportSuccess(false);
    setImportResult(null);
    setImportErrors([]);
    
    try {
      if (!file) {
        throw new Error('请选择文件');
      }
      
      if (file.size === 0) {
        throw new Error('上传的文件为空');
      }
      
      const data: ParsedExcelData = await parseExcelFile(file, (p) => {
        setImportProgress(p);
      });
      
      if (!data || !data.rows || data.rows.length === 0) {
        throw new Error('文件中没有有效数据');
      }
      
      const totalRows = data.rows.flatMap(group => group).length;
      if (totalRows === 0) {
        throw new Error('文件中没有有效数据');
      }
      
      setImportProgress({ percentage: 80, current: totalRows, total: totalRows, message: '解析完成，正在校验数据...' });
      
      let mapping = data.columnMapping;
      if (!mapping) {
        throw new Error('无法识别表格模板，请检查文件格式');
      }
      
      const mappedOrders = mapRawDataToOrders(data.rows, mapping);
      
      const allErrors: string[] = [];
      mappedOrders.forEach((order, index) => {
        const rowNum = index + 2;
        if (order._errors && order._errors.length > 0) {
          order._errors.forEach(error => {
            const fieldNames: Record<string, string> = {
              senderName: '发件人姓名',
              senderPhone: '发件人电话',
              senderAddress: '发件人地址',
              receiverName: '收件人姓名',
              receiverPhone: '收件人电话',
              receiverAddress: '收件人地址',
              weight: '重量',
              quantity: '件数',
              temperature: '温层',
              externalCode: '外部编码'
            };
            const fieldName = fieldNames[error.field] || error.field;
            allErrors.push(`第 ${rowNum} 行 ${fieldName}：${error.message}`);
          });
        }
      });
      
      if (allErrors.length > 0) {
        setImportErrors(allErrors);
        setImportProgress(null);
        setTimeout(() => {
          setImportLoading(false);
        }, 500);
        return;
      }
      
      setImportProgress({ percentage: 90, current: totalRows, total: totalRows, message: '数据校验通过，正在提交...' });
      
      const validOrders = mappedOrders.filter(o => o._valid);
      
      const ordersToSubmit = validOrders.map(o => ({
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
        remark: o.remark
      }));
      
      const result = await insertOrdersBatch(ordersToSubmit);
      
      setImportSuccess(true);
      setImportResult({ success: result.success, failed: result.failed });
      setImportProgress({ percentage: 100, current: totalRows, total: totalRows, message: '导入成功' });
      
      await fetchOrders();
      
      setTimeout(() => {
        setShowImportModal(false);
        setImportSuccess(false);
        setImportResult(null);
        setImportProgress(null);
        setImportErrors([]);
      }, 1000);
      
    } catch (error) {
      setImportProgress(null);
      const errorMsg = error instanceof Error ? error.message : '文件解析或提交失败，请检查文件格式';
      setImportErrors([errorMsg]);
      setTimeout(() => {
        setImportLoading(false);
      }, 500);
    } finally {
      if (importSuccess) {
        setTimeout(() => {
          setImportLoading(false);
        }, 2000);
      }
    }
  }, [fetchOrders]);

  const handleFilterChange = (key: keyof typeof filters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const handleSearch = () => {
    setPagination(prev => ({ ...prev, current: 1 }));
    fetchOrders(filters);
  };

  const handlePageChange = (page: number) => {
    setPagination(prev => ({ ...prev, current: page }));
    fetchOrders(filters);
  };

  const handlePageSizeChange = (pageSize: number) => {
    setPagination(prev => ({ ...prev, pageSize, current: 1 }));
    fetchOrders(filters);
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
    <div className="w-full bg-white rounded-xl shadow-lg">
      <div className="p-6">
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
            <label className="block text-sm font-medium text-gray-600 mb-1">提交时间</label>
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
        <div className="flex flex-wrap justify-end mt-3 gap-2">
          <button
            onClick={() => setShowImportModal(true)}
            className="px-4 py-2 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            导入订单
          </button>
          <button
            onClick={handleBatchDelete}
            disabled={selectedIds.size === 0}
            className={`px-4 py-2 text-sm rounded-lg transition-colors flex items-center gap-2 ${
              selectedIds.size > 0
                ? 'text-white bg-red-600 hover:bg-red-700'
                : 'text-gray-400 bg-gray-100 cursor-not-allowed'
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            批量删除 ({selectedIds.size})
          </button>
          <button
            onClick={handleSearch}
            className="px-4 py-2 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            查询
          </button>
          <button
            onClick={() => {
              const emptyFilters = { externalCode: '', receiverName: '', startDate: '', endDate: '' };
              setFilters(emptyFilters);
              setPagination(prev => ({ ...prev, current: 1 }));
              fetchOrders(emptyFilters);
            }}
            className="px-4 py-2 text-sm text-gray-600 bg-gray-200 rounded-lg hover:bg-gray-300 transition-colors flex items-center gap-2"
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
          
          <div className="overflow-x-auto -mx-4 px-4">
            <table className="w-full border-collapse min-w-[1500px]">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-4 py-2 text-center text-sm font-medium text-gray-600 border-b" style={{ minWidth: '50px' }}>
                    <input
                      type="checkbox"
                      checked={orders.length > 0 && selectedIds.size === orders.length}
                      onChange={handleSelectAll}
                      className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                    />
                  </th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b" style={{ minWidth: '180px' }}>订单编号</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b" style={{ minWidth: '140px' }}>外部编码</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b" style={{ minWidth: '80px' }}>发件人</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b" style={{ minWidth: '80px' }}>收件人</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b" style={{ minWidth: '120px' }}>收件电话</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b" style={{ minWidth: '80px' }}>重量(kg)</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b" style={{ minWidth: '60px' }}>件数</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b" style={{ minWidth: '60px' }}>温层</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b" style={{ minWidth: '150px' }}>提交时间</th>
                  <th className="px-4 py-2 text-left text-sm font-medium text-gray-600 border-b" style={{ minWidth: '80px' }}>状态</th>
                  <th className="px-4 py-2 text-center text-sm font-medium text-gray-600 border-b" style={{ minWidth: '160px' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {orders.map(order => {
                  const status = statusConfig[order.status];
                  return (
                    <tr key={order.id} className={`hover:bg-gray-50 ${selectedIds.has(order.id) ? 'bg-blue-50' : ''}`}>
                      <td className="px-4 py-2 border-b text-center whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(order.id)}
                          onChange={() => handleSelectRow(order.id)}
                          className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                        />
                      </td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b whitespace-nowrap">{order.id}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b whitespace-nowrap">{order.externalCode}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b whitespace-nowrap">{order.senderName}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b whitespace-nowrap">{order.receiverName}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b whitespace-nowrap">{order.receiverPhone}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b whitespace-nowrap">{order.weight}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b whitespace-nowrap">{order.quantity}</td>
                      <td className="px-4 py-2 text-sm text-gray-800 border-b whitespace-nowrap">{order.temperature}</td>
                      <td className="px-4 py-2 text-sm text-gray-600 border-b whitespace-nowrap">{formatDate(order.createdAt)}</td>
                      <td className="px-4 py-2 border-b whitespace-nowrap">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${status.bgColor} ${status.color}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-4 py-2 border-b whitespace-nowrap">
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

      <Modal isOpen={showImportModal} onClose={() => setShowImportModal(false)} title="导入订单">
        <div className="flex flex-col items-center">
          <div className="w-20 h-20 rounded-full bg-blue-50 flex items-center justify-center mb-4">
            {importSuccess ? (
              <svg className="w-10 h-10 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="w-10 h-10 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
            )}
          </div>
          <h3 className="text-lg font-semibold text-gray-800 mb-2">上传Excel文件</h3>
          <p className="text-sm text-gray-500 mb-6 text-center">
            支持多种Excel模板自动识别，包含发件人、收件人信息等字段
          </p>
          
          {(importLoading || importSuccess) && importProgress && (
            <div className={`w-full mb-4 p-4 border rounded-lg transition-all duration-300 ${
              importSuccess 
                ? 'bg-green-50 border-green-200' 
                : 'bg-blue-50 border-blue-200'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-sm font-medium ${
                  importSuccess ? 'text-green-700' : 'text-blue-700'
                }`}>
                  {importProgress.message}
                </span>
                <span className={`text-sm font-medium ${
                  importSuccess ? 'text-green-700' : 'text-blue-700'
                }`}>
                  {importProgress.percentage.toFixed(0)}%
                  {importProgress.total > 0 && ` (${importProgress.current}/${importProgress.total})`}
                </span>
              </div>
              <div className={`w-full h-2 rounded-full ${
                importSuccess ? 'bg-green-200' : 'bg-blue-200'
              }`}>
                <div
                  className={`h-2 rounded-full transition-all duration-300 ${
                    importSuccess ? 'bg-green-600' : 'bg-blue-600'
                  }`}
                  style={{ width: `${importProgress.percentage}%` }}
                />
              </div>
            </div>
          )}

          {importSuccess && importResult && (
            <div className="w-full mb-4 p-4 bg-green-50 border border-green-200 rounded-lg">
              <div className="text-center">
                <p className="text-green-700 font-medium">导入完成</p>
                <p className="text-sm text-green-600 mt-1">
                  成功: {importResult.success} 条，失败: {importResult.failed} 条
                </p>
              </div>
            </div>
          )}
          
          {importErrors.length > 0 && (
            <div className="w-full mb-4 p-4 bg-red-50 border border-red-200 rounded-lg max-h-64 overflow-y-auto">
              <div className="flex items-center gap-2 mb-3">
                <svg className="w-5 h-5 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className="text-red-700 font-medium">数据校验失败（共 {importErrors.length} 条错误）</span>
              </div>
              <ul className="space-y-2">
                {importErrors.map((error, index) => (
                  <li key={index} className="text-sm text-red-600 flex items-start gap-2">
                    <span className="text-red-400">•</span>
                    <span>{error}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          
          {!importLoading && (
            <>
              <label
                htmlFor="import-excel"
                className="px-6 py-3 text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors cursor-pointer flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                选择文件
              </label>
              <input
                type="file"
                accept=".xls,.xlsx"
                onChange={handleFileUpload}
                className="hidden"
                id="import-excel"
              />
              <p className="mt-3 text-xs text-gray-400">支持 .xls 和 .xlsx 格式</p>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
