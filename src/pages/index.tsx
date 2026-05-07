import { useState } from 'react';
import ExcelUploader from '@/components/ExcelUploader';
import ColumnMappingEditor from '@/components/ColumnMappingEditor';
import OrderPreview from '@/components/OrderPreview';
import OrderList from '@/components/OrderList';
import type { ParsedExcelData, ColumnMapping, Order } from '@/types';
import { mapRawDataToOrders, addOrders } from '@/utils';
import type { MappedOrder } from '@/utils/excelParser';

type Step = 'upload' | 'mapping' | 'preview';

export default function Home() {
  const [activeTab, setActiveTab] = useState<'import' | 'list'>('import');
  const [currentStep, setCurrentStep] = useState<Step>('upload');
  const [parsedData, setParsedData] = useState<ParsedExcelData | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [orders, setOrders] = useState<MappedOrder[]>([]);

  const handleFileParsed = (data: ParsedExcelData) => {
    setParsedData(data);
    if (data.columnMapping) {
      setMapping(data.columnMapping);
      const mappedOrders = mapRawDataToOrders(data.rows, data.columnMapping);
      setOrders(mappedOrders);
      setCurrentStep('preview');
    } else {
      setCurrentStep('mapping');
    }
  };

  const handleMappingConfirm = (confirmedMapping: ColumnMapping) => {
    setMapping(confirmedMapping);
    if (parsedData) {
      const mappedOrders = mapRawDataToOrders(parsedData.rows, confirmedMapping);
      setOrders(mappedOrders);
      setCurrentStep('preview');
    }
  };

  const handleOrderSubmit = () => {
    try {
      const validOrders = orders.filter(o => o._valid);
      const ordersToSubmit: Array<Omit<Order, 'id' | 'status' | 'createdAt'>> = validOrders.map(o => ({
        externalCode: o.externalCode,
        senderName: o.senderName,
        senderPhone: o.senderPhone,
        senderAddress: o.senderAddress,
        receiverName: o.receiverName,
        receiverPhone: o.receiverPhone,
        receiverAddress: o.receiverAddress,
        weight: o.weight,
        quantity: o.quantity,
        temperature: o.temperature,
        remark: o.remark
      }));
      addOrders(ordersToSubmit);
      alert(`成功提交 ${ordersToSubmit.length} 条订单`);
      setCurrentStep('upload');
      setParsedData(null);
      setMapping(null);
      setOrders([]);
    } catch (error) {
      alert('提交失败，请重试');
    }
  };

  const handleBackToUpload = () => {
    setCurrentStep('upload');
    setParsedData(null);
    setMapping(null);
    setOrders([]);
  };

  const renderContent = () => {
    if (activeTab === 'import') {
      switch (currentStep) {
        case 'upload':
          return <ExcelUploader onFileParsed={handleFileParsed} />;
        case 'mapping':
          return parsedData ? (
            <ColumnMappingEditor
              columns={parsedData.columns}
              initialMapping={mapping}
              onConfirm={handleMappingConfirm}
              onCancel={handleBackToUpload}
            />
          ) : null;
        case 'preview':
          return (
            <OrderPreview
              orders={orders}
              onConfirm={handleOrderSubmit}
              onBack={() => setCurrentStep('mapping')}
            />
          );
        default:
          return null;
      }
    } else {
      return <OrderList />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-blue-600 text-white">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <svg className="w-8 h-8 mr-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              <h1 className="text-xl font-bold">物流批量下单系统</h1>
            </div>
            <nav className="flex gap-1">
              <button
                onClick={() => { setActiveTab('import'); setCurrentStep('upload'); }}
                className={`px-4 py-2 rounded-lg transition-colors flex items-center gap-2 ${
                  activeTab === 'import'
                    ? 'bg-blue-700 text-white'
                    : 'text-blue-200 hover:bg-blue-500'
                }`}
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                导入订单
              </button>
              <button
                onClick={() => setActiveTab('list')}
                className={`px-4 py-2 rounded-lg transition-colors flex items-center gap-2 ${
                  activeTab === 'list'
                    ? 'bg-blue-700 text-white'
                    : 'text-blue-200 hover:bg-blue-500'
                }`}
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
                订单管理
              </button>
            </nav>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-6 py-6">
        {renderContent()}
      </main>
    </div>
  );
}
