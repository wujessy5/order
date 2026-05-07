import { useState } from 'react';
import type { ColumnMapping } from '@/types';

interface ColumnMappingEditorProps {
  columns: string[];
  initialMapping: ColumnMapping | null;
  onConfirm: (mapping: ColumnMapping) => void;
  onCancel: () => void;
}

const fieldLabels: Record<keyof ColumnMapping, string> = {
  externalCode: '外部编码',
  senderName: '发件人姓名',
  senderPhone: '发件人电话',
  senderAddress: '发件人地址',
  receiverName: '收件人姓名',
  receiverPhone: '收件人电话',
  receiverAddress: '收件人地址',
  weight: '重量',
  quantity: '件数',
  temperature: '温层',
  remark: '备注'
};

const requiredFields: (keyof ColumnMapping)[] = [
  'senderName', 'senderPhone', 'senderAddress',
  'receiverName', 'receiverPhone', 'receiverAddress'
];

export default function ColumnMappingEditor({
  columns,
  initialMapping,
  onConfirm,
  onCancel
}: ColumnMappingEditorProps) {
  const [mapping, setMapping] = useState<ColumnMapping>(
    initialMapping || {
      externalCode: '',
      senderName: '',
      senderPhone: '',
      senderAddress: '',
      receiverName: '',
      receiverPhone: '',
      receiverAddress: '',
      weight: '',
      quantity: '',
      temperature: '',
      remark: ''
    }
  );
  const [error, setError] = useState('');

  const handleChange = (field: keyof ColumnMapping, value: string) => {
    setMapping(prev => ({ ...prev, [field]: value }));
    if (error) setError('');
  };

  const handleConfirm = () => {
    const missingFields = requiredFields.filter(f => !mapping[f]);
    
    if (missingFields.length > 0) {
      setError(`请配置以下必填字段: ${missingFields.map(f => fieldLabels[f]).join(', ')}`);
      return;
    }
    
    onConfirm(mapping);
  };

  return (
    <div className="w-full bg-white rounded-xl shadow-lg p-6">
      <h3 className="text-lg font-semibold text-gray-800 mb-6">字段映射配置</h3>
      
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
          {error}
        </div>
      )}
      
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 mb-6">
        {(Object.keys(fieldLabels) as (keyof ColumnMapping)[]).map(field => (
          <div key={field}>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {fieldLabels[field]}
              {requiredFields.includes(field) && (
                <span className="text-red-500 ml-1">*</span>
              )}
            </label>
            <select
              value={mapping[field]}
              onChange={(e) => handleChange(field, e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">请选择</option>
              {columns.map(col => (
                <option key={col} value={col}>{col}</option>
              ))}
            </select>
          </div>
        ))}
      </div>
      
      <div className="flex justify-end gap-3">
        <button
          onClick={onCancel}
          className="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
        >
          取消
        </button>
        <button
          onClick={handleConfirm}
          className="px-4 py-2 text-white bg-blue-500 rounded-lg hover:bg-blue-600 transition-colors"
        >
          确认映射
        </button>
      </div>
    </div>
  );
}
