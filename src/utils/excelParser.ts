import * as XLSX from 'xlsx';
import type { ParsedExcelData, ColumnMapping, TemplatePattern, SavedMapping, ParseProgress } from '@/types';

const STORAGE_KEY = 'logistics_order_mappings';

function getSavedMappings(): SavedMapping[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

function saveMappings(mappings: SavedMapping[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mappings));
  } catch {
    console.error('Failed to save mappings to localStorage');
  }
}

function calculateSimilarity(columns1: string[], columns2: string[]): number {
  const set1 = new Set(columns1.map(c => c.toLowerCase().trim()));
  const set2 = new Set(columns2.map(c => c.toLowerCase().trim()));
  
  let intersection = 0;
  set1.forEach(col => {
    if (set2.has(col)) {
      intersection++;
    }
  });
  
  const union = set1.size + set2.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

const templatePatterns: TemplatePattern[] = [
  {
    name: '标准模板',
    matchScore: 100,
    mappings: {
      externalCode: ['外部编码', '订单号', '运单号', '单号', '订单编码', '外部单号', '外部订单号'],
      senderName: ['发件人姓名', '寄件人', '发货人', '发件人', '寄件人姓名'],
      senderPhone: ['发件人电话', '寄件人电话', '发货人电话', '发件人手机', '寄件人手机', '发货电话'],
      senderAddress: ['发件人地址', '寄件人地址', '发货地址', '发货人地址'],
      receiverName: ['收件人姓名', '收货人', '收件人', '收货人姓名'],
      receiverPhone: ['收件人电话', '收货人电话', '收件人手机', '收货人手机', '收货电话'],
      receiverAddress: ['收件人地址', '收货地址', '收货人地址'],
      weight: ['重量', '重量(kg)', 'weight', 'Weight', 'KG', '公斤'],
      quantity: ['件数', '数量', '包裹数', '个数', 'num', 'quantity'],
      temperature: ['温层', '温度', '冷链', '温控', 'temp', '温度要求'],
      remark: ['备注', '备注信息', '说明', '备注栏', 'remarks', '附言']
    }
  },
  {
    name: '电商模板',
    matchScore: 95,
    mappings: {
      externalCode: ['订单编号', '交易号', '订单ID', '订单号'],
      senderName: ['卖家姓名', '商家', '供应商', '店铺名称'],
      senderPhone: ['卖家电话', '商家电话', '供应商电话'],
      senderAddress: ['卖家地址', '商家地址', '仓库地址'],
      receiverName: ['买家姓名', '顾客', '用户', '收货人'],
      receiverPhone: ['买家电话', '顾客电话', '用户电话'],
      receiverAddress: ['买家地址', '收货地址', '顾客地址'],
      weight: ['商品重量', '重量', '重量(g)', '重量(kg)'],
      quantity: ['商品数量', '购买数量', '数量', '件数'],
      temperature: ['配送要求', '温度要求', '温层'],
      remark: ['订单备注', '买家留言', '备注']
    }
  },
  {
    name: '企业模板',
    matchScore: 90,
    mappings: {
      externalCode: ['业务单号', '工单号', '申请单号', '单号'],
      senderName: ['经办人', '申请人', '联系人', '发件人'],
      senderPhone: ['联系电话', '经办人电话', '申请人电话'],
      senderAddress: ['公司地址', '单位地址', '发件地址'],
      receiverName: ['对接人', '接收人', '收件人', '联系人'],
      receiverPhone: ['对接电话', '接收人电话', '收件人电话'],
      receiverAddress: ['接收地址', '目的地', '送达地址'],
      weight: ['物品重量', '重量', '总重量'],
      quantity: ['物品数量', '箱数', '件数', '数量'],
      temperature: ['特殊要求', '温度', '温层'],
      remark: ['备注说明', '事项说明', '备注']
    }
  },
  {
    name: '物流模板',
    matchScore: 85,
    mappings: {
      externalCode: ['外部订单号', '订单号', '运单号', '单号'],
      senderName: ['发货人', '发件人', '寄件人'],
      senderPhone: ['发货电话', '发件人电话', '寄件人电话'],
      senderAddress: ['发货地址', '发件人地址', '寄件人地址'],
      receiverName: ['收货人', '收件人'],
      receiverPhone: ['收货电话', '收件人电话'],
      receiverAddress: ['收货地址', '收件人地址'],
      weight: ['重量(kg)', '重量', 'KG'],
      quantity: ['数量', '件数', '包裹数'],
      temperature: ['温度要求', '温层', '温度'],
      remark: ['附言', '备注', '说明']
    }
  },
  {
    name: '英文模板',
    matchScore: 80,
    mappings: {
      externalCode: ['Ref Code', 'Reference', 'Order No', 'Order ID', 'Order Number', 'Tracking No'],
      senderName: ['Sender', 'Shipper', 'From Name', 'Sender Name'],
      senderPhone: ['Sender Tel', 'Sender Phone', 'Shipper Tel', 'Shipper Phone', 'From Tel'],
      senderAddress: ['Sender Address', 'Shipper Address', 'From Address'],
      receiverName: ['Receiver', 'Consignee', 'To Name', 'Receiver Name'],
      receiverPhone: ['Receiver Tel', 'Receiver Phone', 'Consignee Tel', 'Consignee Phone', 'To Tel'],
      receiverAddress: ['Receiver Address', 'Consignee Address', 'To Address'],
      weight: ['Weight (kg)', 'Weight', 'Weight(kg)', 'KG', 'Kilograms'],
      quantity: ['Qty', 'Quantity', 'Pieces', 'Number', 'Count'],
      temperature: ['Temp Zone', 'Temperature', 'Temp', 'Cold Chain', 'Thermal'],
      remark: ['Note', 'Notes', 'Remarks', 'Comments', 'Message']
    }
  }
];

export interface ValidationError {
  rowIndex: number;
  field: string;
  message: string;
}

export interface MappedOrder extends Omit<import('@/types').Order, 'id' | 'status' | 'createdAt'> {
  _valid: boolean;
  _errors: ValidationError[];
}

const ALLOWED_TEMPERATURES = ['常温', '冷藏', '冷冻'];
const PHONE_REGEX = /^1[3-9]\d{9}$/;

function cleanPhoneNumber(value: string): string {
  return value.replace(/[^\d]/g, '');
}

function formatPhoneNumber(value: string): string {
  let cleaned = String(value).trim();
  
  if (cleaned.length === 0) {
    return '';
  }
  
  if (cleaned.startsWith("'")) {
    cleaned = cleaned.substring(1).trim();
  }
  
  if (cleaned.includes('E+') || cleaned.includes('e+')) {
    const numValue = parseFloat(cleaned);
    cleaned = numValue.toFixed(0);
  }
  
  cleaned = cleaned.replace(/[^\d]/g, '');
  
  if (cleaned.startsWith('+86')) {
    cleaned = cleaned.substring(3);
  } else if (cleaned.startsWith('86')) {
    cleaned = cleaned.substring(2);
  }
  
  if (cleaned.length === 11 && cleaned.startsWith('1')) {
    return cleaned;
  }
  
  if (cleaned.length === 13 && cleaned.startsWith('861')) {
    return cleaned.substring(2);
  }
  
  return cleaned;
}

function validateField(
  rowIndex: number,
  field: string,
  value: string | number | null | undefined
): ValidationError[] {
  const errors: ValidationError[] = [];
  const stringValue = String(value || '').trim();
  
  switch (field) {
    case 'senderName':
      if (!stringValue) {
        errors.push({ rowIndex, field, message: '发件人姓名不能为空' });
      }
      break;
      
    case 'senderPhone':
      if (!stringValue) {
        errors.push({ rowIndex, field, message: '发件人电话不能为空' });
      } else {
        const cleanedPhone = cleanPhoneNumber(String(value));
        if (!PHONE_REGEX.test(cleanedPhone)) {
          errors.push({ rowIndex, field, message: `发件人电话格式不正确（应为11位手机号），当前值: "${stringValue}"，清理后: "${cleanedPhone}"` });
        }
      }
      break;
      
    case 'senderAddress':
      if (!stringValue) {
        errors.push({ rowIndex, field, message: '发件人地址不能为空' });
      }
      break;
      
    case 'receiverName':
      if (!stringValue) {
        errors.push({ rowIndex, field, message: '收件人姓名不能为空' });
      }
      break;
      
    case 'receiverPhone':
      if (!stringValue) {
        errors.push({ rowIndex, field, message: '收件人电话不能为空' });
      } else {
        const cleanedPhone = cleanPhoneNumber(String(value));
        if (!PHONE_REGEX.test(cleanedPhone)) {
          errors.push({ rowIndex, field, message: `收件人电话格式不正确（应为11位手机号），当前值: "${stringValue}"，清理后: "${cleanedPhone}"` });
        }
      }
      break;
      
    case 'receiverAddress':
      if (!stringValue) {
        errors.push({ rowIndex, field, message: '收件人地址不能为空' });
      }
      break;
      
    case 'weight':
      if (!stringValue) {
        errors.push({ rowIndex, field, message: '重量不能为空' });
      } else {
        const numValue = parseFloat(stringValue);
        if (isNaN(numValue) || numValue <= 0) {
          errors.push({ rowIndex, field, message: '重量必须为正数' });
        }
      }
      break;
      
    case 'quantity':
      if (!stringValue) {
        errors.push({ rowIndex, field, message: '件数不能为空' });
      } else {
        const numValue = parseInt(stringValue, 10);
        if (isNaN(numValue) || numValue <= 0 || !Number.isInteger(numValue)) {
          errors.push({ rowIndex, field, message: '件数必须为正整数' });
        }
      }
      break;
      
    case 'temperature':
      if (!stringValue) {
        errors.push({ rowIndex, field, message: '温层不能为空' });
      } else if (!ALLOWED_TEMPERATURES.includes(stringValue)) {
        errors.push({ rowIndex, field, message: `温层必须为以下值之一: ${ALLOWED_TEMPERATURES.join(' / ')}` });
      }
      break;
  }
  
  return errors;
}

function isHeaderRow(row: (string | number)[]): boolean {
  if (row.length === 0) return false;
  
  const headerKeywords = [
    '订单号', '外部编码', '发货人', '发件人', '收货人', '收件人',
    '电话', '手机', '地址', '重量', '件数', '数量', '温层', '温度', '备注',
    'Ref Code', 'Sender', 'Receiver', 'Weight', 'Qty', 'Temp'
  ];
  
  const titleKeywords = [
    '发件方信息', '收件方信息', '货物信息', '订单信息', '物流信息',
    '基本信息', '详细信息', '信息', '资料'
  ];
  
  let matchCount = 0;
  let titleCount = 0;
  
  row.forEach(cell => {
    const cellStr = String(cell).trim();
    if (cellStr) {
      for (const keyword of headerKeywords) {
        if (cellStr.includes(keyword)) {
          matchCount++;
          break;
        }
      }
      
      for (const titleKeyword of titleKeywords) {
        if (cellStr === titleKeyword) {
          titleCount++;
          break;
        }
      }
    }
  });
  
  if (titleCount >= 2) {
    return false;
  }
  
  return matchCount >= 3;
}

function isDescriptionRow(row: (string | number)[]): boolean {
  const descriptionKeywords = ['说明', '备注', '必填', '注意', '提示', '重量', '温层'];
  
  let matchCount = 0;
  const cellStr = String(row[0] || '').trim();
  
  if (!cellStr) return false;
  
  for (const keyword of descriptionKeywords) {
    if (cellStr.includes(keyword)) {
      matchCount++;
    }
  }
  
  return matchCount >= 2;
}

export function parseExcelFile(
  file: File,
  onProgress?: (progress: ParseProgress) => void
): Promise<ParsedExcelData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    const reportProgress = (percentage: number, current: number, total: number, message: string) => {
      if (onProgress) {
        onProgress({ percentage, current, total, message });
      }
    };
    
    reader.onload = (e) => {
      try {
        reportProgress(10, 0, 100, '正在解析Excel文件...');
        
        const data = e.target?.result as ArrayBuffer;
        const workbook = XLSX.read(data, { type: 'array' });
        
        reportProgress(20, 0, 100, '正在读取工作表...');
        
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        
        reportProgress(30, 0, jsonData.length, '正在识别表头...');
        
        const columns: string[] = [];
        const rows: Record<string, string | number>[][] = [];
        
        if (jsonData.length > 0) {
          let headerRowIndex = 0;
          
          for (let i = 0; i < Math.min(5, jsonData.length); i++) {
            const row = jsonData[i] as (string | number)[];
            if (isHeaderRow(row) && !isDescriptionRow(row)) {
              headerRowIndex = i;
              break;
            }
          }
          
          const headerRow = jsonData[headerRowIndex] as (string | number)[];
          headerRow.forEach(cell => {
            columns.push(String(cell).trim());
          });
          
          reportProgress(40, 0, jsonData.length - headerRowIndex - 1, '正在解析数据行...');
          
          const totalDataRows = jsonData.length - headerRowIndex - 1;
          let processedRows = 0;
          
          for (let i = headerRowIndex + 1; i < jsonData.length; i++) {
            const row = jsonData[i] as (string | number)[];
            const rowObj: Record<string, string | number> = {};
            let hasContent = false;
            
            row.forEach((cell, index) => {
              if (columns[index]) {
                rowObj[columns[index]] = cell;
                if (cell !== undefined && cell !== null && String(cell).trim() !== '') {
                  hasContent = true;
                }
              }
            });
            
            if (hasContent) {
              rows.push([rowObj]);
            }
            
            processedRows++;
            if (processedRows % 100 === 0 || processedRows === totalDataRows) {
              const progress = 40 + Math.round((processedRows / totalDataRows) * 30);
              reportProgress(progress, processedRows, totalDataRows, `正在解析第 ${processedRows} 行...`);
            }
          }
        }
        
        reportProgress(75, 0, 100, '正在匹配模板...');
        
        const savedMapping = findSimilarMapping(columns);
        const columnMapping = savedMapping || detectTemplate(columns);
        
        reportProgress(100, rows.length, rows.length, '解析完成');
        
        resolve({ columns, rows, columnMapping });
      } catch (error) {
        reject(error);
      }
    };
    
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsArrayBuffer(file);
  });
}

export function parseExcelFileWithWorker(
  file: File,
  onProgress?: (progress: ParseProgress) => void
): Promise<ParsedExcelData> {
  return new Promise((resolve, reject) => {
    const worker = new Worker('/excelParser.worker.js');
    const reader = new FileReader();
    
    const reportProgress = (percentage: number, current: number, total: number, message: string) => {
      if (onProgress) {
        onProgress({ percentage, current, total, message });
      }
    };
    
    worker.onmessage = (e) => {
      const { type, data, message } = e.data;
      
      if (type === 'parsed') {
        reportProgress(100, data.totalRows, data.totalRows, '解析完成');
        worker.terminate();
        
        const rows: Record<string, string | number>[][] = data.rows.map((row: Record<string, string | number>) => [row]);
        resolve({
          columns: data.columns,
          rows,
          columnMapping: data.columnMapping
        });
      } else if (type === 'error') {
        worker.terminate();
        reject(new Error(message));
      }
    };
    
    worker.onerror = () => {
      worker.terminate();
      reject(new Error('Worker执行失败'));
    };
    
    reader.onload = (e) => {
      reportProgress(5, 0, 100, '正在准备数据...');
      const arrayBuffer = e.target?.result as ArrayBuffer;
      worker.postMessage({ type: 'parse', data: arrayBuffer }, [arrayBuffer]);
    };
    
    reader.onerror = () => {
      worker.terminate();
      reject(new Error('文件读取失败'));
    };
    
    reader.readAsArrayBuffer(file);
  });
}

function detectTemplate(columns: string[]): ColumnMapping | null {
  let bestMatch: TemplatePattern | null = null;
  let bestScore = 0;
  
  for (const pattern of templatePatterns) {
    let score = 0;
    const mapping: Partial<ColumnMapping> = {};
    const usedColumns = new Set<string>();
    
    for (const [field, aliases] of Object.entries(pattern.mappings)) {
      let matchedColumn: string | undefined;
      
      for (const alias of aliases) {
        let found = columns.find(col => col === alias && !usedColumns.has(col));
        
        if (!found) {
          found = columns.find(col => col.includes(alias) && !usedColumns.has(col));
        }
        
        if (!found && !mapping[field as keyof ColumnMapping]) {
          found = columns.find(col => alias.includes(col) && !usedColumns.has(col));
        }
        
        if (found) {
          matchedColumn = found;
          usedColumns.add(found);
          break;
        }
      }
      
      if (matchedColumn) {
        mapping[field as keyof ColumnMapping] = matchedColumn;
        score += 10;
      }
    }
    
    const matchedFields = Object.keys(mapping).length;
    const fieldBonus = matchedFields * 2;
    score += fieldBonus;
    
    if (score > bestScore) {
      bestScore = score;
      bestMatch = { ...pattern };
    }
  }
  
  if (bestMatch && bestScore >= 30) {
    const finalMapping: ColumnMapping = {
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
    };
    
    const usedColumns = new Set<string>();
    
    for (const [field, aliases] of Object.entries(bestMatch.mappings)) {
      for (const alias of aliases) {
        const matchedColumn = columns.find(col => 
          (col.includes(alias) || alias.includes(col)) && !usedColumns.has(col)
        );
        if (matchedColumn) {
          finalMapping[field as keyof ColumnMapping] = matchedColumn;
          usedColumns.add(matchedColumn);
          break;
        }
      }
    }
    
    return finalMapping;
  }
  
  return null;
}

export function mapRawDataToOrders(
  rawRows: Record<string, string | number>[][],
  mapping: ColumnMapping,
  onProgress?: (progress: ParseProgress) => void
): MappedOrder[] {
  const orders: MappedOrder[] = [];
  const totalRows = rawRows.length;
  
  for (let rowGroupIndex = 0; rowGroupIndex < rawRows.length; rowGroupIndex++) {
    for (const row of rawRows[rowGroupIndex]) {
      const rowIndex = rowGroupIndex + 2;
      const allErrors: ValidationError[] = [];
      
      const senderPhoneRaw = row[mapping.senderPhone];
      const receiverPhoneRaw = row[mapping.receiverPhone];
      
      const order: MappedOrder = {
        externalCode: String(row[mapping.externalCode] || ''),
        senderName: String(row[mapping.senderName] || ''),
        senderPhone: senderPhoneRaw !== undefined && senderPhoneRaw !== null 
          ? formatPhoneNumber(String(senderPhoneRaw)) 
          : '',
        senderAddress: String(row[mapping.senderAddress] || ''),
        receiverName: String(row[mapping.receiverName] || ''),
        receiverPhone: receiverPhoneRaw !== undefined && receiverPhoneRaw !== null 
          ? formatPhoneNumber(String(receiverPhoneRaw)) 
          : '',
        receiverAddress: String(row[mapping.receiverAddress] || ''),
        weight: parseFloat(String(row[mapping.weight] || '0')),
        quantity: parseInt(String(row[mapping.quantity] || '1')),
        temperature: String(row[mapping.temperature] || '常温'),
        remark: String(row[mapping.remark] || ''),
        _valid: true,
        _errors: []
      };
      
      const requiredFields: (keyof ColumnMapping)[] = [
        'senderName', 'senderPhone', 'senderAddress',
        'receiverName', 'receiverPhone', 'receiverAddress',
        'weight', 'quantity', 'temperature'
      ];
      
      requiredFields.forEach(field => {
        const columnName = mapping[field];
        if (columnName !== undefined) {
          const errors = validateField(rowIndex, field, row[columnName]);
          allErrors.push(...errors);
        }
      });
      
      order._errors = allErrors;
      order._valid = allErrors.length === 0;
      
      if (order.externalCode || order.senderName || order.receiverName) {
        orders.push(order);
      }
    }
    
    if (onProgress && (rowGroupIndex + 1) % 100 === 0) {
      const progress = 75 + Math.round(((rowGroupIndex + 1) / totalRows) * 25);
      onProgress({
        percentage: progress,
        current: rowGroupIndex + 1,
        total: totalRows,
        message: `正在验证第 ${rowGroupIndex + 1} 条记录...`
      });
    }
  }
  
  if (onProgress) {
    onProgress({
      percentage: 100,
      current: totalRows,
      total: totalRows,
      message: '验证完成'
    });
  }
  
  return orders;
}

const CHUNK_SIZE = 200;

export async function mapRawDataToOrdersAsync(
  rawRows: Record<string, string | number>[][],
  mapping: ColumnMapping,
  onProgress?: (progress: ParseProgress) => void
): Promise<MappedOrder[]> {
  return new Promise((resolve) => {
    const orders: MappedOrder[] = [];
    const totalRows = rawRows.length;
    let currentIndex = 0;
    
    const processChunk = () => {
      const endIndex = Math.min(currentIndex + CHUNK_SIZE, totalRows);
      
      for (let i = currentIndex; i < endIndex; i++) {
        const rowGroup = rawRows[i];
        for (const row of rowGroup) {
          const rowIndex = i + 2;
          const allErrors: ValidationError[] = [];
          
          const senderPhoneRaw = row[mapping.senderPhone];
          const receiverPhoneRaw = row[mapping.receiverPhone];
          
          const order: MappedOrder = {
            externalCode: String(row[mapping.externalCode] || ''),
            senderName: String(row[mapping.senderName] || ''),
            senderPhone: senderPhoneRaw !== undefined && senderPhoneRaw !== null 
              ? formatPhoneNumber(String(senderPhoneRaw)) 
              : '',
            senderAddress: String(row[mapping.senderAddress] || ''),
            receiverName: String(row[mapping.receiverName] || ''),
            receiverPhone: receiverPhoneRaw !== undefined && receiverPhoneRaw !== null 
              ? formatPhoneNumber(String(receiverPhoneRaw)) 
              : '',
            receiverAddress: String(row[mapping.receiverAddress] || ''),
            weight: parseFloat(String(row[mapping.weight] || '0')),
            quantity: parseInt(String(row[mapping.quantity] || '1')),
            temperature: String(row[mapping.temperature] || '常温'),
            remark: String(row[mapping.remark] || ''),
            _valid: true,
            _errors: []
          };
          
          const requiredFields: (keyof ColumnMapping)[] = [
            'senderName', 'senderPhone', 'senderAddress',
            'receiverName', 'receiverPhone', 'receiverAddress',
            'weight', 'quantity', 'temperature'
          ];
          
          requiredFields.forEach(field => {
            const columnName = mapping[field];
            if (columnName !== undefined) {
              const errors = validateField(rowIndex, field, row[columnName]);
              allErrors.push(...errors);
            }
          });
          
          order._errors = allErrors;
          order._valid = allErrors.length === 0;
          
          if (order.externalCode || order.senderName || order.receiverName) {
            orders.push(order);
          }
        }
      }
      
      currentIndex = endIndex;
      
      if (onProgress) {
        const progress = 75 + Math.round((currentIndex / totalRows) * 25);
        onProgress({
          percentage: progress,
          current: currentIndex,
          total: totalRows,
          message: `正在验证第 ${currentIndex} 条记录...`
        });
      }
      
      if (currentIndex < totalRows) {
        setTimeout(processChunk, 0);
      } else {
        if (onProgress) {
          onProgress({
            percentage: 100,
            current: totalRows,
            total: totalRows,
            message: '验证完成'
          });
        }
        resolve(orders);
      }
    };
    
    processChunk();
  });
}

export function getAllValidationErrors(orders: MappedOrder[]): ValidationError[] {
  const allErrors: ValidationError[] = [];
  orders.forEach(order => {
    allErrors.push(...order._errors);
  });
  return allErrors;
}

export function saveMappingRule(columns: string[], mapping: ColumnMapping, name?: string): void {
  const mappings = getSavedMappings();
  
  const existingMapping = mappings.find(m => 
    calculateSimilarity(m.columns, columns) >= 0.9
  );
  
  if (existingMapping) {
    existingMapping.mapping = mapping;
    existingMapping.usageCount++;
  } else {
    const newMapping: SavedMapping = {
      id: Date.now().toString(),
      name: name || `模板${mappings.length + 1}`,
      columns: [...columns],
      mapping: { ...mapping },
      createdAt: new Date().toISOString(),
      usageCount: 1
    };
    mappings.push(newMapping);
  }
  
  saveMappings(mappings);
}

export function findSimilarMapping(columns: string[]): ColumnMapping | null {
  const mappings = getSavedMappings();
  
  let bestMatch: SavedMapping | null = null;
  let bestSimilarity = 0;
  
  for (const mapping of mappings) {
    const similarity = calculateSimilarity(mapping.columns, columns);
    if (similarity > bestSimilarity && similarity >= 0.7) {
      bestSimilarity = similarity;
      bestMatch = mapping;
    }
  }
  
  if (bestMatch) {
    bestMatch.usageCount++;
    saveMappings(mappings);
    return { ...bestMatch.mapping };
  }
  
  return null;
}

export function getAllSavedMappings(): SavedMapping[] {
  return getSavedMappings();
}

export function deleteMapping(id: string): void {
  const mappings = getSavedMappings().filter(m => m.id !== id);
  saveMappings(mappings);
}

export function updateMappingName(id: string, name: string): void {
  const mappings = getSavedMappings();
  const mapping = mappings.find(m => m.id === id);
  if (mapping) {
    mapping.name = name;
    saveMappings(mappings);
  }
}
