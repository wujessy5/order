import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import type { MappedOrder, ValidationError } from '@/utils/excelParser';
import { getOrders } from '@/utils/storage';
import { insertOrdersBatch } from '@/utils/supabase';
import * as XLSX from 'xlsx';

interface OrderPreviewProps {
  orders: MappedOrder[];
  onConfirm: () => void;
  onBack: () => void;
}

const ALLOWED_TEMPERATURES = ['常温', '冷藏', '冷冻'];
const PHONE_REGEX = /^1[3-9]\d{9}$/;

function cleanPhoneNumber(value: string): string {
  return value.replace(/[^\d]/g, '');
}

interface EditableCellProps {
  value: string | number;
  field: string;
  rowIndex: number;
  colIndex: number;
  onChange: (value: string | number) => void;
  errors: ValidationError[];
  onMove: (direction: 'next' | 'prev') => void;
}

function EditableCell({ value, field, rowIndex, colIndex, onChange, errors, onMove }: EditableCellProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(String(value));
  const inputRef = useRef<HTMLInputElement>(null);
  const hasError = errors.some(e => e.field === field);
  const fieldError = errors.find(e => e.field === field);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleBlur = () => {
    setIsEditing(false);
    if (editValue !== String(value)) {
      let finalValue: string | number = editValue;
      if (field === 'weight') {
        finalValue = parseFloat(editValue) || 0;
      } else if (field === 'quantity') {
        finalValue = parseInt(editValue, 10) || 0;
      }
      onChange(finalValue);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleBlur();
      onMove('next');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      handleBlur();
      onMove(e.shiftKey ? 'prev' : 'next');
    } else if (e.key === 'Escape') {
      setEditValue(String(value));
      setIsEditing(false);
    }
  };

  const handleClick = () => {
    setEditValue(String(value));
    setIsEditing(true);
  };

  return (
    <td
      className={`relative px-3 py-2 text-sm border-b transition-colors ${
        hasError ? 'bg-red-50' : 'hover:bg-gray-50'
      } ${isEditing ? 'bg-yellow-50' : ''}`}
      onClick={handleClick}
    >
      {isEditing ? (
        <input
          ref={inputRef}
          type={field === 'weight' || field === 'quantity' ? 'number' : 'text'}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          className="w-full px-2 py-1 border-2 border-blue-400 rounded focus:outline-none focus:ring-2 focus:ring-blue-200"
          placeholder={`请输入${getFieldLabel(field)}`}
          min={field === 'quantity' ? '1' : '0'}
          step={field === 'weight' ? '0.1' : undefined}
        />
      ) : (
        <span className={`truncate ${hasError ? 'text-red-600 font-medium' : 'text-gray-800'}`}>
          {String(value) || '-'}
        </span>
      )}
      {hasError && (
        <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 z-20">
          <span className="px-2 py-1 text-xs text-white bg-red-600 rounded whitespace-nowrap shadow-lg">
            {fieldError?.message}
          </span>
        </div>
      )}
    </td>
  );
}

function getFieldLabel(field: string): string {
  const labels: Record<string, string> = {
    externalCode: '外部编码',
    senderName: '发件人姓名',
    senderPhone: '发件人电话',
    senderAddress: '发件人地址',
    receiverName: '收件人姓名',
    receiverPhone: '收件人电话',
    receiverAddress: '收件人地址',
    weight: '重量(kg)',
    quantity: '件数',
    temperature: '温层',
    remark: '备注'
  };
  return labels[field] || field;
}

export default function OrderPreview({ orders: initialOrders, onConfirm, onBack }: OrderPreviewProps) {
  const [orders, setOrders] = useState<MappedOrder[]>(initialOrders);
  const [existingOrders, setExistingOrders] = useState<{ externalCode: string }[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitProgress, setSubmitProgress] = useState(0);
  const [submitResult, setSubmitResult] = useState<{ success: number; failed: number; errors: string[] } | null>(null);

  useEffect(() => {
    const savedOrders = getOrders();
    setExistingOrders(savedOrders.map(o => ({ externalCode: o.externalCode })));
  }, []);

  const duplicateInfo = useMemo(() => {
    const codeMap = new Map<string, { currentBatch: number[], existing: boolean }>();
    
    existingOrders.forEach(order => {
      if (order.externalCode) {
        const code = order.externalCode.trim();
        if (!codeMap.has(code)) {
          codeMap.set(code, { currentBatch: [], existing: false });
        }
        codeMap.get(code)!.existing = true;
      }
    });

    orders.forEach((order, index) => {
      if (order.externalCode) {
        const code = order.externalCode.trim();
        if (!codeMap.has(code)) {
          codeMap.set(code, { currentBatch: [], existing: false });
        }
        codeMap.get(code)!.currentBatch.push(index);
      }
    });

    const duplicates: Record<number, string> = {};
    codeMap.forEach((info, code) => {
      const { currentBatch, existing } = info;
      
      if (currentBatch.length > 1 || existing) {
        currentBatch.forEach(index => {
          const messages: string[] = [];
          
          if (currentBatch.length > 1) {
            const otherIndices = currentBatch.filter(i => i !== index);
            messages.push(`与第${otherIndices.map(i => i + 2).join('、')}行重复`);
          }
          
          if (existing) {
            messages.push('与已存在订单重复');
          }
          
          duplicates[index] = messages.join('；');
        });
      }
    });

    return duplicates;
  }, [orders, existingOrders]);

  const validateOrder = useCallback((order: MappedOrder, rowIndex: number): ValidationError[] => {
    const errors: ValidationError[] = [];
    
    const requiredFields = [
      { key: 'senderName' as const, label: '发件人姓名' },
      { key: 'senderPhone' as const, label: '发件人电话' },
      { key: 'senderAddress' as const, label: '发件人地址' },
      { key: 'receiverName' as const, label: '收件人姓名' },
      { key: 'receiverPhone' as const, label: '收件人电话' },
      { key: 'receiverAddress' as const, label: '收件人地址' },
      { key: 'weight' as const, label: '重量(kg)' },
      { key: 'quantity' as const, label: '件数' },
      { key: 'temperature' as const, label: '温层' },
    ];

    requiredFields.forEach(({ key, label }) => {
      const value = order[key];
      
      if (!value && value !== 0) {
        errors.push({ rowIndex, field: key, message: `${label}不能为空` });
      } else if (key === 'senderPhone' || key === 'receiverPhone') {
        const cleaned = cleanPhoneNumber(String(value));
        if (cleaned && !PHONE_REGEX.test(cleaned)) {
          errors.push({ rowIndex, field: key, message: `${label}格式不正确（应为11位手机号）` });
        }
      } else if (key === 'weight') {
        const numValue = typeof value === 'number' ? value : parseFloat(String(value));
        if (!isNaN(numValue) && numValue <= 0) {
          errors.push({ rowIndex, field: key, message: `${label}必须为正数` });
        }
      } else if (key === 'quantity') {
        const numValue = typeof value === 'number' ? value : parseInt(String(value), 10);
        if (!isNaN(numValue) && (numValue <= 0 || !Number.isInteger(numValue))) {
          errors.push({ rowIndex, field: key, message: `${label}必须为正整数` });
        }
      } else if (key === 'temperature') {
        if (value && !ALLOWED_TEMPERATURES.includes(String(value))) {
          errors.push({ rowIndex, field: key, message: `${label}必须为常温、冷藏或冷冻之一` });
        }
      }
    });

    return errors;
  }, []);

  const updateField = useCallback((rowIndex: number, field: string, value: string | number) => {
    setOrders(prevOrders => {
      const newOrders = [...prevOrders];
      const order = { ...newOrders[rowIndex] };
      
      (order as any)[field] = value;
      
      const errors = validateOrder(order, rowIndex + 2);
      order._errors = errors;
      order._valid = errors.length === 0;
      
      newOrders[rowIndex] = order;
      return newOrders;
    });
  }, [validateOrder]);

  const fields = ['externalCode', 'senderName', 'senderPhone', 'senderAddress', 'receiverName', 'receiverPhone', 'receiverAddress', 'weight', 'quantity', 'temperature', 'remark'];
  
  const handleCellMove = useCallback((rowIndex: number, colIndex: number, direction: 'next' | 'prev') => {
    const totalRows = orders.length;
    const totalCols = fields.length;
    
    let newRowIndex = rowIndex;
    let newColIndex = colIndex;
    
    if (direction === 'next') {
      newColIndex++;
      if (newColIndex >= totalCols) {
        newColIndex = 0;
        newRowIndex++;
        if (newRowIndex >= totalRows) {
          newRowIndex = totalRows - 1;
          newColIndex = totalCols - 1;
        }
      }
    } else {
      newColIndex--;
      if (newColIndex < 0) {
        newColIndex = totalCols - 1;
        newRowIndex--;
        if (newRowIndex < 0) {
          newRowIndex = 0;
          newColIndex = 0;
        }
      }
    }
  }, [orders.length]);

  const deleteRow = useCallback((rowIndex: number) => {
    setOrders(prevOrders => prevOrders.filter((_, i) => i !== rowIndex));
  }, []);

  const addRow = useCallback(() => {
    const rowIndex = orders.length + 2;
    const newOrder: MappedOrder = {
      externalCode: '',
      senderName: '',
      senderPhone: '',
      senderAddress: '',
      receiverName: '',
      receiverPhone: '',
      receiverAddress: '',
      weight: 0,
      quantity: 1,
      temperature: '常温',
      remark: '',
      _valid: false,
      _errors: [
        { rowIndex, field: 'senderName', message: '发件人姓名不能为空' },
        { rowIndex, field: 'senderPhone', message: '发件人电话不能为空' },
        { rowIndex, field: 'senderAddress', message: '发件人地址不能为空' },
        { rowIndex, field: 'receiverName', message: '收件人姓名不能为空' },
        { rowIndex, field: 'receiverPhone', message: '收件人电话不能为空' },
        { rowIndex, field: 'receiverAddress', message: '收件人地址不能为空' },
        { rowIndex, field: 'weight', message: '重量(kg)必须为正数' },
      ]
    };
    setOrders(prevOrders => [...prevOrders, newOrder]);
  }, [orders.length]);

  const handleSubmit = useCallback(async () => {
    const currentHasErrors = orders.some(o => !o._valid);
    if (currentHasErrors) {
      alert('存在验证错误，请先修正所有错误后再提交');
      return;
    }

    setIsSubmitting(true);
    setSubmitProgress(0);
    setSubmitResult(null);

    try {
      const validOrders = orders.filter(o => o._valid);
      const ordersToInsert = validOrders.map(order => ({
        external_code: order.externalCode,
        sender_name: order.senderName,
        sender_phone: order.senderPhone,
        sender_address: order.senderAddress,
        receiver_name: order.receiverName,
        receiver_phone: order.receiverPhone,
        receiver_address: order.receiverAddress,
        weight: typeof order.weight === 'number' ? order.weight : parseFloat(String(order.weight)) || 0,
        quantity: typeof order.quantity === 'number' ? order.quantity : parseInt(String(order.quantity), 10) || 1,
        temperature: order.temperature,
        remark: order.remark
      }));

      const interval = setInterval(() => {
        setSubmitProgress(prev => {
          if (prev >= 90) return prev;
          return prev + Math.random() * 10;
        });
      }, 200);

      const result = await insertOrdersBatch(ordersToInsert);
      
      clearInterval(interval);
      setSubmitProgress(100);

      setSubmitResult(result);
      
      if (result.success > 0) {
        onConfirm();
      }
    } catch (error) {
      setSubmitResult({
        success: 0,
        failed: orders.filter(o => o._valid).length,
        errors: [(error as Error).message]
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [orders, onConfirm]);

  const exportToExcel = useCallback(() => {
    const headers = [
      { key: 'externalCode', label: '外部编码' },
      { key: 'senderName', label: '发件人姓名' },
      { key: 'senderPhone', label: '发件人电话' },
      { key: 'senderAddress', label: '发件人地址' },
      { key: 'receiverName', label: '收件人姓名' },
      { key: 'receiverPhone', label: '收件人电话' },
      { key: 'receiverAddress', label: '收件人地址' },
      { key: 'weight', label: '重量(kg)' },
      { key: 'quantity', label: '件数' },
      { key: 'temperature', label: '温层' },
      { key: 'remark', label: '备注' },
    ];

    const data = orders.map(order => {
      const row: Record<string, string | number> = {};
      headers.forEach(h => {
        row[h.label] = (order as any)[h.key] || '';
      });
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, '订单数据');
    
    XLSX.writeFile(workbook, `订单数据_${new Date().toISOString().split('T')[0]}.xlsx`);
  }, [orders]);

  const allErrors = useMemo(() => {
    const errors: { rowIndex: number; field: string; message: string }[] = [];
    orders.forEach((order, index) => {
      errors.push(...order._errors);
    });
    return errors;
  }, [orders]);

  const validOrders = orders.filter(o => o._valid);
  const invalidOrders = orders.filter(o => !o._valid);
  const hasErrors = invalidOrders.length > 0;

  return (
    <div className="w-full bg-white rounded-xl shadow-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-800">订单预览 (共 {orders.length} 条)</h3>
        <div className="flex gap-2">
          <button
            onClick={addRow}
            className="px-4 py-2 text-sm text-green-600 bg-green-50 border border-green-200 rounded-lg hover:bg-green-100 transition-colors flex items-center gap-1"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            新增行
          </button>
          <button
            onClick={exportToExcel}
            className="px-4 py-2 text-sm text-blue-600 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors flex items-center gap-1"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            导出Excel
          </button>
        </div>
      </div>

      {allErrors.length > 0 && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
          <div className="flex items-start">
            <svg className="w-5 h-5 text-red-600 mt-0.5 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="flex-1">
              <p className="font-medium text-red-800">数据验证失败</p>
              <p className="text-sm text-red-700">
                发现 {allErrors.length} 处错误，请修正后再提交。
              </p>
            </div>
          </div>
          
          <div className="mt-3 max-h-40 overflow-y-auto">
            <ul className="space-y-1">
              {allErrors.slice(0, 30).map((error, index) => (
                <li key={index} className="text-sm text-red-600 flex items-start">
                  <span className="font-medium">第{error.rowIndex}行，{getFieldLabel(error.field)}:</span>
                  <span className="ml-1">{error.message}</span>
                </li>
              ))}
              {allErrors.length > 30 && (
                <li className="text-sm text-red-500">... 还有 {allErrors.length - 30} 条错误</li>
              )}
            </ul>
          </div>
        </div>
      )}

      <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
        <div className="flex items-start">
          <svg className="w-5 h-5 text-blue-600 mt-0.5 mr-2 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div>
            <p className="font-medium text-blue-800">数据验证结果</p>
            <p className="text-sm text-blue-700">
              共 {orders.length} 条记录，其中 {validOrders.length} 条验证通过，{invalidOrders.length} 条存在错误。
            </p>
          </div>
        </div>
      </div>

      <div className="relative overflow-x-auto" style={{ maxHeight: '600px' }}>
        <div className="min-w-[1200px]">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-gray-100 sticky top-0 z-10">
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '60px' }}>行号</th>
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '80px' }}>状态</th>
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '120px' }}>外部编码</th>
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '100px' }}>发件人姓名</th>
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '120px' }}>发件人电话</th>
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '200px' }}>发件人地址</th>
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '100px' }}>收件人姓名</th>
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '120px' }}>收件人电话</th>
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '200px' }}>收件人地址</th>
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '80px' }}>重量(kg)</th>
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '60px' }}>件数</th>
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '80px' }}>温层</th>
                <th className="px-3 py-2 text-left text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '120px' }}>备注</th>
                <th className="px-3 py-2 text-center text-sm font-medium text-gray-600 border-b bg-gray-100" style={{ minWidth: '60px' }}>操作</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order, index) => {
                const hasDuplicate = !!duplicateInfo[index];
                const isInvalid = !order._valid;
                
                return (
                  <tr 
                    key={index} 
                    className={`hover:bg-gray-50 transition-colors ${
                      isInvalid ? 'bg-red-50' : hasDuplicate ? 'bg-yellow-50' : ''
                    }`}
                  >
                    <td className="px-3 py-2 text-sm font-medium text-gray-600 border-b bg-gray-50">
                      {index + 2}
                    </td>
                    <td className="px-3 py-2 border-b">
                      <div className="flex items-center gap-2">
                        {order._valid ? (
                          <svg className="w-5 h-5 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        ) : (
                          <svg className="w-5 h-5 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        )}
                        {hasDuplicate && (
                          <span className="text-xs text-yellow-600 bg-yellow-100 px-2 py-0.5 rounded">重复</span>
                        )}
                      </div>
                      {hasDuplicate && (
                        <div className="text-xs text-yellow-600 mt-1">{duplicateInfo[index]}</div>
                      )}
                    </td>
                    <EditableCell
                      value={order.externalCode}
                      field="externalCode"
                      rowIndex={index}
                      colIndex={0}
                      onChange={(value) => updateField(index, 'externalCode', value)}
                      errors={order._errors}
                      onMove={(direction) => handleCellMove(index, 0, direction)}
                    />
                    <EditableCell
                      value={order.senderName}
                      field="senderName"
                      rowIndex={index}
                      colIndex={1}
                      onChange={(value) => updateField(index, 'senderName', value)}
                      errors={order._errors}
                      onMove={(direction) => handleCellMove(index, 1, direction)}
                    />
                    <EditableCell
                      value={order.senderPhone}
                      field="senderPhone"
                      rowIndex={index}
                      colIndex={2}
                      onChange={(value) => updateField(index, 'senderPhone', value)}
                      errors={order._errors}
                      onMove={(direction) => handleCellMove(index, 2, direction)}
                    />
                    <EditableCell
                      value={order.senderAddress}
                      field="senderAddress"
                      rowIndex={index}
                      colIndex={3}
                      onChange={(value) => updateField(index, 'senderAddress', value)}
                      errors={order._errors}
                      onMove={(direction) => handleCellMove(index, 3, direction)}
                    />
                    <EditableCell
                      value={order.receiverName}
                      field="receiverName"
                      rowIndex={index}
                      colIndex={4}
                      onChange={(value) => updateField(index, 'receiverName', value)}
                      errors={order._errors}
                      onMove={(direction) => handleCellMove(index, 4, direction)}
                    />
                    <EditableCell
                      value={order.receiverPhone}
                      field="receiverPhone"
                      rowIndex={index}
                      colIndex={5}
                      onChange={(value) => updateField(index, 'receiverPhone', value)}
                      errors={order._errors}
                      onMove={(direction) => handleCellMove(index, 5, direction)}
                    />
                    <EditableCell
                      value={order.receiverAddress}
                      field="receiverAddress"
                      rowIndex={index}
                      colIndex={6}
                      onChange={(value) => updateField(index, 'receiverAddress', value)}
                      errors={order._errors}
                      onMove={(direction) => handleCellMove(index, 6, direction)}
                    />
                    <EditableCell
                      value={order.weight}
                      field="weight"
                      rowIndex={index}
                      colIndex={7}
                      onChange={(value) => updateField(index, 'weight', value)}
                      errors={order._errors}
                      onMove={(direction) => handleCellMove(index, 7, direction)}
                    />
                    <EditableCell
                      value={order.quantity}
                      field="quantity"
                      rowIndex={index}
                      colIndex={8}
                      onChange={(value) => updateField(index, 'quantity', value)}
                      errors={order._errors}
                      onMove={(direction) => handleCellMove(index, 8, direction)}
                    />
                    <EditableCell
                      value={order.temperature}
                      field="temperature"
                      rowIndex={index}
                      colIndex={9}
                      onChange={(value) => updateField(index, 'temperature', value)}
                      errors={order._errors}
                      onMove={(direction) => handleCellMove(index, 9, direction)}
                    />
                    <EditableCell
                      value={order.remark}
                      field="remark"
                      rowIndex={index}
                      colIndex={10}
                      onChange={(value) => updateField(index, 'remark', value)}
                      onMove={(direction) => handleCellMove(index, 10, direction)}
                      errors={order._errors}
                    />
                    <td className="px-3 py-2 border-b text-center">
                      <button
                        onClick={() => deleteRow(index)}
                        className="p-1.5 text-red-500 hover:bg-red-100 rounded transition-colors"
                        title="删除此行"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {isSubmitting && (
        <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-blue-700">正在提交订单...</span>
            <span className="text-sm font-medium text-blue-700">{Math.round(submitProgress)}%</span>
          </div>
          <div className="w-full bg-blue-200 rounded-full h-2">
            <div 
              className="bg-blue-600 h-2 rounded-full transition-all duration-200"
              style={{ width: `${submitProgress}%` }}
            />
          </div>
        </div>
      )}

      {submitResult && (
        <div className={`mb-4 p-4 border rounded-lg ${
          submitResult.success > 0 ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'
        }`}>
          <div className="flex items-center gap-2 mb-2">
            {submitResult.success > 0 ? (
              <svg className="w-5 h-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="w-5 h-5 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            )}
            <span className={`font-medium ${
              submitResult.success > 0 ? 'text-green-800' : 'text-red-800'
            }`}>提交结果汇总</span>
          </div>
          <p className="text-sm text-gray-700">
            成功：{submitResult.success} 条，失败：{submitResult.failed} 条
          </p>
          {submitResult.errors.length > 0 && (
            <div className="mt-2 max-h-32 overflow-y-auto">
              <ul className="space-y-1">
                {submitResult.errors.slice(0, 10).map((error, index) => (
                  <li key={index} className="text-sm text-red-600">{error}</li>
                ))}
                {submitResult.errors.length > 10 && (
                  <li className="text-sm text-red-500">... 还有 {submitResult.errors.length - 10} 条错误</li>
                )}
              </ul>
            </div>
          )}
          <button
            onClick={() => setSubmitResult(null)}
            className="mt-3 px-4 py-1 text-sm text-blue-600 hover:bg-blue-100 rounded transition-colors"
          >
            关闭
          </button>
        </div>
      )}

      <div className="flex justify-end gap-3 mt-4">
        <button
          onClick={onBack}
          disabled={isSubmitting}
          className={`px-4 py-2 rounded-lg transition-colors ${
            isSubmitting 
              ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
              : 'text-gray-600 bg-gray-100 hover:bg-gray-200'
          }`}
        >
          返回修改
        </button>
        <button
          onClick={handleSubmit}
          disabled={hasErrors || isSubmitting}
          className={`px-6 py-2 rounded-lg font-medium transition-colors flex items-center gap-2 ${
            hasErrors || isSubmitting
              ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
              : 'bg-blue-500 text-white hover:bg-blue-600'
          }`}
        >
          {isSubmitting ? (
            <>
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              提交中...
            </>
          ) : hasErrors ? (
            '请先修正错误'
          ) : (
            '确认提交订单'
          )}
        </button>
      </div>
    </div>
  );
}
