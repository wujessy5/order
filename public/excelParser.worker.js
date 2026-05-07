self.importScripts('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');

const templatePatterns = [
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

const ALLOWED_TEMPERATURES = ['常温', '冷藏', '冷冻'];
const PHONE_REGEX = /^1[3-9]\d{9}$/;

function cleanPhoneNumber(value) {
  return String(value).replace(/[^\d]/g, '');
}

function formatPhoneNumber(value) {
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

function validateField(rowIndex, field, value) {
  const errors = [];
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
        const cleanedPhone = cleanPhoneNumber(value);
        if (!PHONE_REGEX.test(cleanedPhone)) {
          errors.push({ rowIndex, field, message: '发件人电话格式不正确（应为11位手机号）' });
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
        const cleanedPhone = cleanPhoneNumber(value);
        if (!PHONE_REGEX.test(cleanedPhone)) {
          errors.push({ rowIndex, field, message: '收件人电话格式不正确（应为11位手机号）' });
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
        errors.push({ rowIndex, field, message: '温层必须为常温、冷藏或冷冻之一' });
      }
      break;
  }
  
  return errors;
}

function isHeaderRow(row) {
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

function isDescriptionRow(row) {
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

function detectTemplate(columns) {
  let bestMatch = null;
  let bestScore = 0;
  
  for (const pattern of templatePatterns) {
    let score = 0;
    const mapping = {};
    const usedColumns = new Set();
    
    for (const [field, aliases] of Object.entries(pattern.mappings)) {
      let matchedColumn;
      
      for (const alias of aliases) {
        let found = columns.find(col => col === alias && !usedColumns.has(col));
        
        if (!found) {
          found = columns.find(col => col.includes(alias) && !usedColumns.has(col));
        }
        
        if (!found && !mapping[field]) {
          found = columns.find(col => alias.includes(col) && !usedColumns.has(col));
        }
        
        if (found) {
          matchedColumn = found;
          usedColumns.add(found);
          break;
        }
      }
      
      if (matchedColumn) {
        mapping[field] = matchedColumn;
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
    const finalMapping = {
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
    
    const usedColumns = new Set();
    
    for (const [field, aliases] of Object.entries(bestMatch.mappings)) {
      for (const alias of aliases) {
        const matchedColumn = columns.find(col => 
          (col.includes(alias) || alias.includes(col)) && !usedColumns.has(col)
        );
        if (matchedColumn) {
          finalMapping[field] = matchedColumn;
          usedColumns.add(matchedColumn);
          break;
        }
      }
    }
    
    return finalMapping;
  }
  
  return null;
}

const STORAGE_KEY = 'logistics_order_mappings';

function getSavedMappings() {
  try {
    const data = self.localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

function calculateSimilarity(columns1, columns2) {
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

function findSimilarMapping(columns) {
  const mappings = getSavedMappings();
  
  let bestMatch = null;
  let bestSimilarity = 0;
  
  for (const mapping of mappings) {
    const similarity = calculateSimilarity(mapping.columns, columns);
    if (similarity > bestSimilarity && similarity >= 0.7) {
      bestSimilarity = similarity;
      bestMatch = mapping;
    }
  }
  
  if (bestMatch) {
    return { ...bestMatch.mapping };
  }
  
  return null;
}

function processChunk(chunk, mapping, startRowIndex) {
  const orders = [];
  
  for (let i = 0; i < chunk.length; i++) {
    const row = chunk[i];
    const rowIndex = startRowIndex + i + 2;
    const allErrors = [];
    
    const senderPhoneRaw = row[mapping.senderPhone];
    const receiverPhoneRaw = row[mapping.receiverPhone];
    
    const order = {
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
    
    const requiredFields = [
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
  
  return orders;
}

self.addEventListener('message', function(e) {
  const { type, data } = e.data;
  
  if (type === 'parse') {
    try {
      const workbook = XLSX.read(data, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
      
      let headerRowIndex = 0;
      
      for (let i = 0; i < Math.min(5, jsonData.length); i++) {
        const row = jsonData[i];
        if (isHeaderRow(row) && !isDescriptionRow(row)) {
          headerRowIndex = i;
          break;
        }
      }
      
      const headerRow = jsonData[headerRowIndex];
      const columns = headerRow.map(cell => String(cell).trim());
      
      const savedMapping = findSimilarMapping(columns);
      const columnMapping = savedMapping || detectTemplate(columns);
      
      const rows = [];
      for (let i = headerRowIndex + 1; i < jsonData.length; i++) {
        const row = jsonData[i];
        const rowObj = {};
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
          rows.push(rowObj);
        }
      }
      
      self.postMessage({
        type: 'parsed',
        data: {
          columns,
          rows,
          columnMapping,
          totalRows: rows.length
        }
      });
      
    } catch (error) {
      self.postMessage({
        type: 'error',
        message: error.message
      });
    }
  } else if (type === 'processChunk') {
    try {
      const { chunk, mapping, startRowIndex } = data;
      const orders = processChunk(chunk, mapping, startRowIndex);
      
      self.postMessage({
        type: 'chunkProcessed',
        data: {
          orders,
          chunkSize: chunk.length,
          startRowIndex
        }
      });
    } catch (error) {
      self.postMessage({
        type: 'error',
        message: error.message
      });
    }
  }
});