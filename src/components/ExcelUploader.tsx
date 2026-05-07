import { useState, useCallback, useRef } from 'react';
import type { ParsedExcelData } from '@/types';
import { parseExcelFile } from '@/utils/excelParser';

interface ExcelUploaderProps {
  onFileParsed: (data: ParsedExcelData) => void;
}

export default function ExcelUploader({ onFileParsed }: ExcelUploaderProps) {
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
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

    setLoading(true);
    try {
      const data = await parseExcelFile(file);
      onFileParsed(data);
      alert('文件解析成功');
    } catch (error) {
      alert('文件解析失败，请检查文件格式');
    } finally {
      setLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }, [onFileParsed]);

  return (
    <div className="w-full max-w-md mx-auto bg-white rounded-xl shadow-lg p-8">
      <div className="flex flex-col items-center">
        <div className="w-20 h-20 rounded-full bg-blue-50 flex items-center justify-center mb-4">
          <svg className="w-10 h-10 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-gray-800 mb-2">上传Excel文件</h3>
        <p className="text-sm text-gray-500 mb-6 text-center">
          支持多种Excel模板自动识别，包含发件人、收件人信息等字段
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xls,.xlsx"
          onChange={handleFileChange}
          className="hidden"
          id="excel-upload"
        />
        <label
          htmlFor="excel-upload"
          className={`px-8 py-3 bg-blue-500 text-white rounded-lg cursor-pointer font-medium transition-all hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
          </svg>
          {loading ? '解析中...' : '选择文件'}
        </label>
        <p className="text-xs text-gray-400 mt-4">
          支持 .xls 和 .xlsx 格式
        </p>
      </div>
    </div>
  );
}
